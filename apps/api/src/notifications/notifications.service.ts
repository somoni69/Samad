import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { TODAY } from "@wedom/shared";
import type { AuthUser } from "../auth/auth-user";
import { ruleActive } from "../common/ledger";
import { forRoles, notify, userOfEmployee } from "../common/notify";
import { toPlain } from "../common/plain";
import { requireTenantId } from "../common/tenant";

const visibleTo = (user: AuthUser) => ({ audience: { hasSome: ["all", `role:${user.role}`, `user:${user.id}`] } });

@Injectable()
export class NotificationsService {
  /** What this user may see; `read` is personal (legacy global flag OR a NotificationRead row). */
  async list(user: AuthUser): Promise<unknown> {
    const rows = await prisma.notification.findMany({
      where: visibleTo(user),
      orderBy: [{ at: "desc" }, { id: "desc" }],
      include: { reads: { where: { userId: user.id }, select: { userId: true } } },
    });
    return toPlain(rows.map(({ reads, ...row }) => ({ ...row, read: row.read || reads.length > 0 })));
  }

  async unreadCount(user: AuthUser): Promise<{ unread: number; critical: number }> {
    const rows = (await this.list(user)) as { read: boolean; critical: boolean }[];
    const unread = rows.filter((row) => !row.read);
    return { unread: unread.length, critical: unread.filter((row) => row.critical).length };
  }

  async markRead(id: string, user: AuthUser): Promise<unknown> {
    const row = await prisma.notification.findFirst({ where: { id, ...visibleTo(user) }, select: { id: true } });
    if (!row) throw new NotFoundException("Notification not found");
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

  /**
   * Overdue installments: one notification per active contract (keyed by its earliest overdue item), so repeated
   * scans never duplicate. Gated by the installment_overdue alert rule. "Today" is the demo clock (shared TODAY).
   */
  async scanOverdue(): Promise<{ created: number; contracts: number }> {
    const tenantId = await requireTenantId();
    return prisma.$transaction(async (tx) => {
      if (!(await ruleActive(tx, tenantId, "installment_overdue"))) return { created: 0, contracts: 0 };
      const items = await tx.paymentScheduleItem.findMany({
        where: { dueDate: { lt: TODAY }, contract: { status: "active" } },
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
          body: `${first.contract.number}: ${rows.length} плат., ${debt.toFixed(2)} ${first.contract.currency}, с ${first.dueDate}`,
          href: "/app/debts",
          critical: true,
          rule: true,
          audience: [...forRoles("director", "accountant", "sales_head"), ...(await userOfEmployee(tx, first.contract.managerId))],
          dedupeKey: `overdue:${contractId}:${first.id}`,
        });
      }
      return { created, contracts: byContract.size };
    });
  }
}
