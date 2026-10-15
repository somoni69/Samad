import { ConflictException } from "@nestjs/common";
import type { Prisma } from "@wedom/db";
import { DEFAULT_USD_TO_TJS, TODAY, allocate } from "@wedom/shared";
import { newSeqId } from "./ids";

/** Same timestamp format as demoStore (`${today}T12:00:00`). */
export function stamp(): string {
  return `${TODAY}T12:00:00`;
}

export function conflict(what: string): never {
  throw new ConflictException(`${what} already liquidated`);
}

export async function writeAudit(
  tx: Prisma.TransactionClient,
  tenantId: string,
  actor: string,
  action: string,
  entity: string,
  entityId: string,
  reason: string | null,
): Promise<void> {
  await tx.auditLog.create({
    data: { id: newSeqId("au"), tenantId, at: stamp(), actor, action, entity, entityId, reason },
  });
}

export async function writeNotification(
  tx: Prisma.TransactionClient,
  tenantId: string,
  author: string,
  title: string,
  body: string,
  href: string,
  flags: { critical: boolean; rule: boolean } = { critical: true, rule: true },
): Promise<void> {
  await tx.notification.create({
    data: { id: newSeqId("nt"), tenantId, at: stamp(), author, title, body, href, critical: flags.critical, rule: flags.rule, read: false },
  });
}

export async function ruleActive(tx: Prisma.TransactionClient, tenantId: string, eventType: string): Promise<boolean> {
  const rule = await tx.alertRule.findFirst({ where: { tenantId, eventType, active: true } });
  return Boolean(rule);
}

/** Port of demo reallocate() for one contract: installment payments fill the schedule in order. */
export async function reallocateContract(tx: Prisma.TransactionClient, contractId: string): Promise<void> {
  const rows = await tx.paymentScheduleItem.findMany({ where: { contractId }, orderBy: { installmentNumber: "asc" } });
  const payments = await tx.clientPayment.findMany({ where: { contractId, status: "posted", paymentType: "installment" } });
  const items = rows.map((row) => ({
    id: row.id,
    contractId: row.contractId,
    plannedAmount: Number(row.plannedAmount),
    paidAmount: 0,
  }));
  allocate(
    items,
    payments.map((p) => ({
      contractId: p.contractId as string,
      status: p.status as "posted",
      paymentType: p.paymentType as "installment",
      paidAt: p.paidAt,
      amount: Number(p.amount),
    })),
  );
  for (const item of items) {
    await tx.paymentScheduleItem.update({ where: { id: item.id }, data: { paidAmount: item.paidAmount } });
  }
}

/** Latest buy rate (ties on the same effectiveFrom are broken by id, newest last). Falls back to the shared default. */
export async function latestRate(tx: Prisma.TransactionClient, tenantId: string): Promise<number> {
  const row = await tx.exchangeRate.findFirst({
    where: { tenantId },
    orderBy: [{ effectiveFrom: "desc" }, { id: "desc" }],
  });
  const quoted = row ? Number(row.buyUsdToTjs) : 0;
  return quoted > 0 ? quoted : DEFAULT_USD_TO_TJS;
}
