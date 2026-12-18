import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { NOTIFICATIONS_LIST_LIMIT, countText, formatDate, formatMoney, type Currency } from "@wedom/shared";
import { todayIso } from "../common/clock";
import type { AuthUser } from "../auth/auth-user";
import { ruleActive } from "../common/ledger";
import { forRoles, notify, userOfEmployee } from "../common/notify";
import { toPlain } from "../common/plain";

/** A notification is visible inside its own tenant, only to the audience it was addressed to, and unless this user hid it. */
export const visibleTo = (user: AuthUser) => ({
  tenantId: user.tenantId,
  audience: { hasSome: ["all", `role:${user.role}`, `user:${user.id}`] },
  reads: { none: { userId: user.id, hidden: true } },
});

@Injectable()
export class NotificationsService {
  /** What this user may see; `read` is personal (legacy global flag OR a NotificationRead row). */
  async list(user: AuthUser): Promise<unknown> {
    const rows = await prisma.notification.findMany({
      where: visibleTo(user),
      orderBy: [{ at: "desc" }, { id: "desc" }],
      include: { reads: { where: { userId: user.id }, select: { userId: true } } },
      take: NOTIFICATIONS_LIST_LIMIT,
    });
    return toPlain(rows.map(({ reads, ...row }) => ({ ...row, read: row.read || reads.length > 0 })));
  }

  async unreadCount(user: AuthUser): Promise<{ unread: number; critical: number }> {
    // Counted in the database: the bell asks for this often and must not load the whole list for two numbers.
    // No personal read mark at all also means "not hidden", so visibleTo's own `reads` condition is covered.
    const where = { ...visibleTo(user), read: false, reads: { none: { userId: user.id } } };
    const [unread, critical] = await Promise.all([
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { ...where, critical: true } }),
    ]);
    return { unread, critical };
  }

  async markRead(id: string, user: AuthUser): Promise<unknown> {
    const row = await prisma.notification.findFirst({ where: { id, ...visibleTo(user) }, select: { id: true } });
    if (!row) throw new NotFoundException("Уведомление не найдено");
    await prisma.notificationRead.createMany({ data: [{ notificationId: id, userId: user.id }], skipDuplicates: true });
    return { ok: true };
  }

  async markAllRead(user: AuthUser): Promise<unknown> {
    const rows = await prisma.notification.findMany({
      where: { ...visibleTo(user), read: false, reads: { none: { userId: user.id } } },
      select: { id: true },
    });
    const result = await prisma.notificationRead.createMany({
      data: rows.map((row) => ({ notificationId: row.id, userId: user.id })),
      skipDuplicates: true,
    });
    return { ok: true, updated: result.count };
  }

  /** Hides everything this user has already read — a personal mark, other audience members keep their copies. */
  async clearRead(user: AuthUser): Promise<unknown> {
    const rows = await prisma.notification.findMany({
      where: { ...visibleTo(user), OR: [{ read: true }, { reads: { some: { userId: user.id } } }] },
      select: { id: true },
    });
    const ids = rows.map((row) => row.id);
    if (ids.length > 0) {
      await prisma.$transaction([
        prisma.notificationRead.updateMany({ where: { userId: user.id, notificationId: { in: ids } }, data: { hidden: true } }),
        prisma.notificationRead.createMany({ data: ids.map((id) => ({ notificationId: id, userId: user.id, hidden: true })), skipDuplicates: true }),
      ]);
    }
    return { ok: true, hidden: ids.length };
  }

  /**
   * Overdue installments of one tenant: one notification per active contract (keyed by its earliest overdue item), so
   * repeated scans never duplicate. Gated by the installment_overdue alert rule. "Today" is the business clock (shared todayIso()).
   */
  async scanOverdue(tenantId: string): Promise<{ created: number; contracts: number }> {
    return prisma.$transaction(async (tx) => {
      if (!(await ruleActive(tx, tenantId, "installment_overdue"))) return { created: 0, contracts: 0 };
      const items = await tx.paymentScheduleItem.findMany({
        where: { dueDate: { lt: todayIso() }, contract: { tenantId, status: "active" } },
        orderBy: [{ contractId: "asc" }, { installmentNumber: "asc" }],
        include: { contract: { select: { number: true, managerId: true, currency: true } } },
      });
      const byContract = new Map<string, typeof items>();
      for (const item of items) {
        if (Number(item.paidAmount) >= Number(item.plannedAmount) - 0.001) continue;
        byContract.set(item.contractId, [...(byContract.get(item.contractId) ?? []), item]);
      }
      let created = 0;
      for (const [contractId, rows] of byContract) {
        const first = rows[0];
        const debt = rows.reduce((acc, row) => acc + Number(row.plannedAmount) - Number(row.paidAmount), 0);
        created += await notify(tx, tenantId, {
          author: "Система",
          title: "Просрочена рассрочка",
          body: `${first.contract.number}: ${countText(rows.length, ["платёж", "платежа", "платежей"])}, ${formatMoney(debt, first.contract.currency as Currency)}, с ${formatDate(first.dueDate)}`,
          href: "/crm/debts",
          critical: true,
          rule: true,
          audience: [...forRoles("director", "accountant", "sales_head"), ...(await userOfEmployee(tx, first.contract.managerId))],
          dedupeKey: `overdue:${contractId}:${first.id}`,
        });
      }
      return { created, contracts: byContract.size };
    });
  }

  /** The scheduler runs without a session, so it walks every tenant instead of guessing one. */
  async scanAllTenants(): Promise<{ created: number; contracts: number }> {
    const tenants = await prisma.tenant.findMany({ select: { id: true } });
    let created = 0;
    let contracts = 0;
    for (const tenant of tenants) {
      const result = await this.scanOverdue(tenant.id);
      created += result.created;
      contracts += result.contracts;
    }
    return { created, contracts };
  }
}
