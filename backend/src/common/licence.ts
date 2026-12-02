import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { prisma, type Prisma } from "@wedom/db";
import { licenceExpired, normalizeLicence, PACKAGES, packageOf, UNRESTRICTED_LICENCE, type Licence } from "@wedom/shared";
import { newSeqId } from "./ids";

/**
 * The licence of a company: packages and seats. It is stored as an AppRecord of kind `licence`, which the
 * customer-facing records API does not accept, so only the vendor's admin endpoints can write it.
 */
export const LICENCE_KIND = "licence";
const LICENCE_KEY = "current";

/** Read on every guarded request, so cached like the role matrix; the admin panel drops the cache on save. */
const TTL_MS = 30 * 1000;
const cache = new Map<string, { licence: Licence; expiresAt: number }>();

/** Inside a transaction (`db` given) the cache is skipped: a seat check must see the row it is about to change. */
export async function loadLicence(tenantId: string, db?: Prisma.TransactionClient): Promise<Licence> {
  const now = Date.now();
  if (!db) {
    const cached = cache.get(tenantId);
    if (cached && cached.expiresAt > now) return cached.licence;
  }
  const row = await (db ?? prisma).appRecord.findUnique({
    where: { tenantId_kind_key: { tenantId, kind: LICENCE_KIND, key: LICENCE_KEY } },
    select: { data: true },
  });
  const licence = row ? normalizeLicence(row.data) : UNRESTRICTED_LICENCE;
  if (!db) cache.set(tenantId, { licence, expiresAt: now + TTL_MS });
  return licence;
}

export function invalidateLicence(tenantId: string): void {
  cache.delete(tenantId);
}

export async function saveLicence(db: Prisma.TransactionClient, tenantId: string, licence: Licence, actor: string): Promise<void> {
  const data = { packages: licence.packages, seatLimit: licence.seatLimit, paidUntil: licence.paidAt ? null : licence.paidUntil, paidAt: licence.paidAt } as Prisma.InputJsonValue;
  await db.appRecord.upsert({
    where: { tenantId_kind_key: { tenantId, kind: LICENCE_KIND, key: LICENCE_KEY } },
    update: { data },
    create: { id: newSeqId("ar"), tenantId, kind: LICENCE_KIND, key: LICENCE_KEY, data, createdBy: actor },
  });
}

export function packageTitle(moduleKey: string): string {
  const pkg = packageOf(moduleKey);
  return PACKAGES.find((item) => item.id === pkg)?.title ?? "этого раздела";
}

/** A seat is an active user account: the people who can sign in. Staff cards without a login (payroll only) are free. */
export function seatsUsed(db: Prisma.TransactionClient, tenantId: string): Promise<number> {
  return db.user.count({ where: { tenantId, active: true } });
}

/** Refuses one more active account when the company has used all its seats. Call inside the writing transaction. */
export async function assertSeatAvailable(db: Prisma.TransactionClient, tenantId: string): Promise<void> {
  const { seatLimit } = await loadLicence(tenantId, db);
  if (seatLimit === null) return;
  const used = await seatsUsed(db, tenantId);
  if (used >= seatLimit) {
    throw new ForbiddenException(
      `Все места по лицензии заняты: ${used} из ${seatLimit}. Отключите неактивную учётную запись или расширьте лицензию у Samad.`,
    );
  }
}

/** A blocked company: nobody of it signs in, live sessions stop on the next request. */
export const BLOCKED_STATUS = "blocked";
export const BLOCKED_MESSAGE = "Доступ компании к Samad приостановлен. Свяжитесь с Samad.";

/** The trial is over and nothing is paid: the company is closed exactly like a blocked one until Samad records the payment. */
export const EXPIRED_MESSAGE = "Пробный доступ к Samad закончился. Чтобы продолжить работу, свяжитесь с Samad.";

/** Refuses a company blocked by hand or past its unpaid trial. Every sign-in door and every request goes through it. */
export async function assertTenantOpen(tenant: { id: string; status: string }): Promise<void> {
  if (tenant.status === BLOCKED_STATUS) throw new UnauthorizedException(BLOCKED_MESSAGE);
  if (licenceExpired(await loadLicence(tenant.id))) throw new UnauthorizedException(EXPIRED_MESSAGE);
}
