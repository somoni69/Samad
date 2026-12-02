import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { editsUntil, formatDate, normalizeLicence, PACKAGES, PACKAGE_IDS, type Licence } from "@wedom/shared";
import { writeAudit } from "../common/ledger";
import { BLOCKED_STATUS, invalidateLicence, LICENCE_KIND, loadLicence, saveLicence } from "../common/licence";
import { recordAdminAction } from "./admin-actions";
import type { UpdateLicenceDto } from "./admin.dto";

/** Who appears in the customer's own journal for a change made from the admin panel. */
const ACTOR = "Samad (администратор)";

export interface AdminTenantRow {
  id: string;
  name: string;
  inn: string;
  city: string;
  status: string;
  tariffPerUnit: number;
  minAnnualFee: number;
  packages: string[];
  seatLimit: number | null;
  paidUntil: string | null;
  paidAt: string | null;
  /** False for a company registered before licences: it runs without limits until a licence is saved. */
  licenceSet: boolean;
  seatsUsed: number;
  users: number;
  employees: number;
  projects: number;
  units: number;
  director: string | null;
  /** False while the director connected by Samad has not set a password with the code from the letter. */
  directorReady: boolean;
  registeredAt: string | null;
  lastSeenAt: string | null;
}

const packageTitles = (ids: string[]) =>
  ids.length ? PACKAGES.filter((item) => ids.includes(item.id)).map((item) => item.title).join(", ") : "только база";

export interface AdminErrorRow {
  id: string;
  source: string;
  message: string;
  stack: string;
  path: string;
  tenant: string | null;
  userEmail: string | null;
  userAgent: string;
  count: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

@Injectable()
export class AdminService {
  /** Open failures of the API and of the screens, the most recent first. */
  async errors(): Promise<{ open: number; rows: AdminErrorRow[] }> {
    const [open, rows] = await Promise.all([
      prisma.errorReport.count({ where: { resolvedAt: null } }),
      prisma.errorReport.findMany({ where: { resolvedAt: null }, orderBy: { lastSeenAt: "desc" }, take: 200 }),
    ]);
    const tenantIds = [...new Set(rows.map((row) => row.tenantId).filter((id): id is string => Boolean(id)))];
    const tenants = tenantIds.length ? await prisma.tenant.findMany({ where: { id: { in: tenantIds } }, select: { id: true, name: true } }) : [];
    return {
      open,
      rows: rows.map((row) => ({
        id: row.id,
        source: row.source,
        message: row.message,
        stack: row.stack,
        path: row.path,
        tenant: tenants.find((tenant) => tenant.id === row.tenantId)?.name ?? null,
        userEmail: row.userEmail,
        userAgent: row.userAgent,
        count: row.count,
        firstSeenAt: row.firstSeenAt.toISOString(),
        lastSeenAt: row.lastSeenAt.toISOString(),
      })),
    };
  }

  /** Marks one failure, or every open one, as dealt with. The same failure happening again reopens its row. */
  async resolveErrors(id: string | null, admin: string, ip = ""): Promise<{ resolved: number }> {
    const one = id ? await prisma.errorReport.findUnique({ where: { id }, select: { message: true } }) : null;
    const result = await prisma.errorReport.updateMany({ where: { resolvedAt: null, ...(id ? { id } : {}) }, data: { resolvedAt: new Date() } });
    if (id && result.count === 0) throw new NotFoundException("Ошибка не найдена или уже закрыта");
    if (result.count) {
      await recordAdminAction({ adminEmail: admin, action: "errors_resolved", details: one ? `закрыта: ${one.message}` : `закрыты все открытые: ${result.count}`, ip });
    }
    return { resolved: result.count };
  }

  async list(): Promise<AdminTenantRow[]> {
    const tenants = await prisma.tenant.findMany({ orderBy: { name: "asc" } });
    const ids = tenants.map((row) => row.id);
    const [licences, activeUsers, allUsers, employees, projects, units, directors, registered, sessions] = await Promise.all([
      prisma.appRecord.findMany({ where: { kind: LICENCE_KIND, tenantId: { in: ids } }, select: { tenantId: true } }),
      prisma.user.groupBy({ by: ["tenantId"], where: { active: true }, _count: { _all: true } }),
      prisma.user.groupBy({ by: ["tenantId"], _count: { _all: true } }),
      prisma.employee.groupBy({ by: ["tenantId"], where: { status: "active" }, _count: { _all: true } }),
      prisma.project.groupBy({ by: ["tenantId"], _count: { _all: true } }),
      // Counted per block in the database: reading every unit of every company just to count them does not scale.
      prisma.block.findMany({ select: { project: { select: { tenantId: true } }, _count: { select: { units: true } } } }),
      prisma.user.findMany({ where: { role: "director", active: true }, orderBy: { createdAt: "asc" }, select: { tenantId: true, email: true, phoneKey: true } }),
      prisma.user.groupBy({ by: ["tenantId"], _min: { createdAt: true } }),
      prisma.staffSession.findMany({
        where: { revokedAt: null },
        orderBy: { lastSeenAt: "desc" },
        distinct: ["userId"],
        select: { lastSeenAt: true, user: { select: { tenantId: true } } },
      }),
    ]);
    const count = (rows: { tenantId: string; _count: { _all: number } }[], id: string) => rows.find((row) => row.tenantId === id)?._count._all ?? 0;
    const unitCount = new Map<string, number>();
    for (const block of units) {
      const tenantId = block.project.tenantId;
      unitCount.set(tenantId, (unitCount.get(tenantId) ?? 0) + block._count.units);
    }
    const lastSeen = new Map<string, Date>();
    for (const session of sessions) {
      const tenantId = session.user.tenantId;
      const known = lastSeen.get(tenantId);
      if (!known || known < session.lastSeenAt) lastSeen.set(tenantId, session.lastSeenAt);
    }

    const rows: AdminTenantRow[] = [];
    for (const tenant of tenants) {
      const licence = await loadLicence(tenant.id);
      rows.push({
        id: tenant.id,
        name: tenant.name,
        inn: tenant.inn,
        city: tenant.city,
        status: tenant.status,
        tariffPerUnit: Number(tenant.tariffPerUnit),
        minAnnualFee: Number(tenant.minAnnualFee),
        packages: licence.packages,
        seatLimit: licence.seatLimit,
        paidUntil: licence.paidUntil,
        paidAt: licence.paidAt,
        licenceSet: licences.some((row) => row.tenantId === tenant.id),
        seatsUsed: count(activeUsers, tenant.id),
        users: count(allUsers, tenant.id),
        employees: count(employees, tenant.id),
        projects: count(projects, tenant.id),
        units: unitCount.get(tenant.id) ?? 0,
        director: directors.find((row) => row.tenantId === tenant.id)?.email ?? null,
        // Ready = the director has a phone that can receive the sign-in code.
        directorReady: ((director) => (director ? Boolean(director.phoneKey) : true))(directors.find((row) => row.tenantId === tenant.id)),
        registeredAt: registered.find((row) => row.tenantId === tenant.id)?._min.createdAt?.toISOString() ?? null,
        lastSeenAt: lastSeen.get(tenant.id)?.toISOString() ?? null,
      });
    }
    return rows;
  }

  /**
   * Saves the licence, status and prices of one company in one transaction and writes the change into that company's own
   * journal, so its director sees who changed the licence and when. A lower seat limit never disables anybody: the
   * company just cannot add accounts until it is under the limit again.
   */
  async update(id: string, body: UpdateLicenceDto, admin: string, ip = ""): Promise<AdminTenantRow> {
    const tenant = await prisma.tenant.findUnique({ where: { id } });
    if (!tenant) throw new NotFoundException("Компания не найдена");
    if (body.packages && body.packages.some((pkg) => !PACKAGE_IDS.includes(pkg))) throw new BadRequestException("Неизвестный пакет");

    // A string of the right shape that is not a day (2026-02-31) would be dropped silently on read: refuse it here.
    if (body.paidUntil && normalizeLicence({ paidUntil: body.paidUntil }).paidUntil === null) {
      throw new BadRequestException("Такой даты «пробный доступ до» нет в календаре");
    }
    if (body.paidAt && normalizeLicence({ paidAt: body.paidAt }).paidAt === null) {
      throw new BadRequestException("Такой даты оплаты нет в календаре");
    }

    await prisma.$transaction(async (tx) => {
      const current = await loadLicence(id, tx);
      const next: Licence = {
        packages: body.packages ? PACKAGE_IDS.filter((pkg) => body.packages!.includes(pkg)) : current.packages,
        seatLimit: body.seatLimit === undefined ? current.seatLimit : body.seatLimit,
        paidUntil: body.paidUntil === undefined ? current.paidUntil : body.paidUntil,
        paidAt: body.paidAt === undefined ? current.paidAt : body.paidAt,
      };
      // Paid once is paid for good: the trial end date goes away with the payment.
      if (next.paidAt) next.paidUntil = null;
      const notes: string[] = [];
      const hasRecord = await tx.appRecord.count({ where: { tenantId: id, kind: LICENCE_KIND } });
      if (body.packages !== undefined || body.seatLimit !== undefined || body.paidUntil !== undefined || body.paidAt !== undefined || !hasRecord) {
        await saveLicence(tx, id, next, admin);
        if (next.packages.join() !== current.packages.join()) notes.push(`пакеты: ${packageTitles(next.packages)}`);
        if (next.seatLimit !== current.seatLimit) notes.push(`мест: ${next.seatLimit ?? "без ограничения"}`);
        if (next.paidAt !== current.paidAt) {
          notes.push(next.paidAt ? `оплачено ${formatDate(next.paidAt)}, бессрочно; правки до ${formatDate(editsUntil(next)!)}` : "оплата снята");
        }
        if (next.paidUntil !== current.paidUntil && !next.paidAt) notes.push(`пробный доступ до: ${next.paidUntil ? formatDate(next.paidUntil) : "без срока"}`);
      }
      const data: { status?: string; tariffPerUnit?: number; minAnnualFee?: number } = {};
      if (body.status && body.status !== tenant.status) {
        data.status = body.status;
        notes.push(body.status === BLOCKED_STATUS ? "доступ приостановлен" : "доступ возобновлён");
      }
      if (body.tariffPerUnit !== undefined && body.tariffPerUnit !== Number(tenant.tariffPerUnit)) {
        data.tariffPerUnit = body.tariffPerUnit;
        notes.push(`тариф за квартиру: ${body.tariffPerUnit}`);
      }
      if (body.minAnnualFee !== undefined && body.minAnnualFee !== Number(tenant.minAnnualFee)) {
        data.minAnnualFee = body.minAnnualFee;
        notes.push(`минимальный пакет: ${body.minAnnualFee}`);
      }
      if (Object.keys(data).length) await tx.tenant.update({ where: { id }, data });
      if (notes.length) {
        await writeAudit(tx, id, ACTOR, "update_licence", "tenant", id, `${notes.join("; ")} (${admin})`);
        await recordAdminAction({ adminEmail: admin, action: "update_licence", targetType: "tenant", targetId: id, targetLabel: tenant.name, details: notes.join("; "), ip }, tx);
      }
    });
    invalidateLicence(id);
    const row = (await this.list()).find((item) => item.id === id);
    if (!row) throw new NotFoundException("Компания не найдена");
    return row;
  }
}
