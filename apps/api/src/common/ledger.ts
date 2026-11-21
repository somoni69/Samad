import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Prisma } from "@wedom/db";
import { DEFAULT_USD_TO_TJS, allocate, formatMoney, sellOf, sum2, type Currency, type DocStatus, type PaymentType } from "@wedom/shared";
import { newSeqId } from "./ids";
import { nowStamp } from "./clock";
import type { Db } from "./tenant-scope";

/** Timestamps of real tenant records, in the same `YYYY-MM-DDTHH:mm:ss` shape the UI expects. */
export function stamp(): string {
  return nowStamp();
}

export function alreadyLiquidated(what: string): never {
  throw new ConflictException(`${what} уже ликвидирован`);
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

/** Both office quotes in effect on a document date: buy prices USD→TJS, sell prices what the client gets in USD. */
export async function quotesOnDate(db: Db, tenantId: string, date: string): Promise<{ buy: number; sell: number }> {
  const day = date.slice(0, 10);
  // effectiveFrom carries a time of day, so the bound is the end of that day: a quote entered this
  // morning must already apply to a document dated today.
  const row = await db.exchangeRate.findFirst({
    where: { tenantId, effectiveFrom: { lte: `${day}T23:59:59` } },
    orderBy: [{ effectiveFrom: "desc" }, { id: "desc" }],
  });
  const buy = row && Number(row.buyUsdToTjs) > 0 ? Number(row.buyUsdToTjs) : DEFAULT_USD_TO_TJS;
  const sell = row && Number(row.sellTjsToUsd) > 0 ? Number(row.sellTjsToUsd) : sellOf(buy);
  return { buy, sell };
}

/** Rate in effect on a document date, exactly like demo rateOnAt(): the last quote up to that day, else the default. */
export async function rateOnDate(db: Db, tenantId: string, date: string): Promise<number> {
  return (await quotesOnDate(db, tenantId, date)).buy;
}

/** Serializes a read-then-create document number for one tenant and one series. */
export async function lockNumberSeries(db: Db, key: string): Promise<void> {
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
}

/** Cash order number КО-#### continuing the tenant's own sequence. */
export async function nextCashNumber(db: Db, tenantId: string): Promise<string> {
  // The number is read then written, so without this lock two concurrent orders can be handed the same number.
  await lockNumberSeries(db, `cash:${tenantId}`);
  let seq = (await db.cashTransaction.count({ where: { tenantId } })) + 1;
  let number = `КО-${String(seq).padStart(4, "0")}`;
  while (await db.cashTransaction.findFirst({ where: { tenantId, number }, select: { id: true } })) {
    seq += 1;
    number = `КО-${String(seq).padStart(4, "0")}`;
  }
  return number;
}

/** Port of demo reallocate(): every posted payment except the down payment fills the schedule in order. */
export async function reallocateContract(db: Db, contractId: string): Promise<void> {
  const rows = await db.paymentScheduleItem.findMany({ where: { contractId }, orderBy: { installmentNumber: "asc" } });
  const payments = await db.clientPayment.findMany({ where: { contractId, status: "posted" }, orderBy: { paidAt: "asc" } });
  const items = rows.map((row) => ({
    id: row.id,
    contractId: row.contractId,
    plannedAmount: Number(row.plannedAmount),
    paidAmount: 0,
  }));
  allocate(
    items,
    payments.map((row) => ({
      contractId: row.contractId,
      status: row.status as DocStatus,
      paymentType: row.paymentType as PaymentType,
      paidAt: row.paidAt,
      amount: Number(row.amount),
    })),
  );
  for (const item of items) {
    await db.paymentScheduleItem.updateMany({ where: { id: item.id, contractId }, data: { paidAmount: item.paidAmount } });
  }
}

/** Recomputes a contract's settlement status from its posted payments, in both directions, together with its unit. */
export async function settleContract(db: Db, contractId: string): Promise<void> {
  const contract = await db.contract.findUnique({ where: { id: contractId } });
  if (!contract || contract.status === "terminated") return;
  const posted = await db.clientPayment.findMany({ where: { contractId, status: "posted" }, select: { amount: true } });
  const settled = sum2(posted.map((row) => Number(row.amount))) >= Number(contract.totalAmount) - 0.001;
  await db.contract.update({ where: { id: contractId }, data: { status: settled ? "completed" : "active" } });
  // A reserved unit keeps its reservation: booking on the chess board is not the same as settlement.
  // The unit is matched through the contract's own tenant, so a foreign id can never be touched.
  await db.unit.updateMany({
    where: { id: contract.unitId, block: { project: { tenantId: contract.tenantId } }, status: { not: "reserved" } },
    data: { status: settled ? "sold" : "installment" },
  });
}

export interface CashOrderRow {
  id: string;
  tenantId: string;
  number: string;
  type: string;
  accountId: string;
  counterAccountId: string | null;
  currency: string;
  amount: Prisma.Decimal;
  amountUsd: Prisma.Decimal;
  amountTjs: Prisma.Decimal;
  status: string;
}

/**
 * Takes money back out of an account during a storno. Posting an expense refuses an overdraft, so the reverse of an
 * income must refuse it too: the limit is part of the write itself, and the refusal rolls the whole storno back.
 */
export async function takeFromAccount(db: Db, tenantId: string, accountId: string, amount: number, what: string): Promise<void> {
  const taken = await db.account.updateMany({
    where: { id: accountId, tenantId, balance: { gte: amount } },
    data: { balance: { decrement: amount } },
  });
  if (taken.count > 0) return;
  const account = await db.account.findFirst({ where: { id: accountId, tenantId }, select: { name: true, balance: true, currency: true } });
  if (!account) return;
  const currency = account.currency as Currency;
  throw new ConflictException(
    `${what}: на счёте «${account.name}» ${formatMoney(Number(account.balance), currency)}, а нужно вернуть ${formatMoney(amount, currency)}. Эти деньги уже потрачены.`,
  );
}

/** Storno of one cash order: marks it liquidated and reverses its balance effect exactly once. False when another session got there first. */
export async function reverseCashOrder(db: Db, order: CashOrderRow, reason: string, actor: string): Promise<boolean> {
  if (order.status === "liquidated") return false;
  // Two sessions can liquidate the same order at once; only the one that flips the status may move the money.
  const claimed = await db.cashTransaction.updateMany({
    where: { id: order.id, status: { not: "liquidated" } },
    data: { status: "liquidated", liquidationReason: reason, liquidatedBy: actor },
  });
  if (claimed.count === 0) return false;
  const amount = Number(order.amount);
  if (order.type === "income") {
    await takeFromAccount(db, order.tenantId, order.accountId, amount, "Ордер нельзя ликвидировать");
  } else {
    await db.account.updateMany({ where: { id: order.accountId, tenantId: order.tenantId }, data: { balance: { increment: amount } } });
  }
  if ((order.type === "transfer" || order.type === "exchange") && order.counterAccountId) {
    const incoming = order.type === "exchange" ? (order.currency === "USD" ? Number(order.amountTjs) : Number(order.amountUsd)) : amount;
    await takeFromAccount(db, order.tenantId, order.counterAccountId, incoming, "Ордер нельзя ликвидировать");
  }
  return true;
}

export interface PaymentOrderInput {
  paymentId: string;
  paidAt: string;
  currency: Currency;
  amount: number;
  exchangeRate: number;
  amountUsd: number;
  amountTjs: number;
  contractId: string;
  contractNumber: string;
  projectId: string | null;
  /** Booked to this account when given, otherwise to the first cash account in the payment currency. */
  accountId?: string | null;
}

/**
 * Books the cash order behind a client payment and returns the account it went to, so the journal and the payment
 * cannot drift apart. Null when the tenant has no account in that currency, as in the demo.
 */
export async function postPaymentOrder(db: Db, tenantId: string, input: PaymentOrderInput): Promise<string | null> {
  const account = input.accountId
    ? await db.account.findFirst({ where: { id: input.accountId, tenantId } })
    : await db.account.findFirst({ where: { tenantId, currency: input.currency, type: "cash" }, orderBy: { id: "asc" } });
  if (!account) return null;
  // The callers filter by currency today, but a mismatched account here would post income in the wrong currency.
  if (account.currency !== input.currency) {
    throw new BadRequestException(`Счёт «${account.name}» в ${account.currency}, платёж в ${input.currency}`);
  }
  await db.account.update({ where: { id: account.id }, data: { balance: { increment: input.amount } } });
  const after = await db.account.findUniqueOrThrow({ where: { id: account.id }, select: { balance: true } });
  await db.cashTransaction.create({
    data: {
      // Same derivation as the demo (`cash-<payment id>`), so the order is recognisable as the payment's cash leg.
      id: `cash-${input.paymentId}`,
      tenantId,
      number: await nextCashNumber(db, tenantId),
      txDate: input.paidAt,
      type: "income",
      accountId: account.id,
      counterAccountId: null,
      projectId: input.projectId,
      categoryId: null,
      contractId: input.contractId,
      counterpartyId: null,
      currency: input.currency,
      amount: input.amount,
      exchangeRate: input.exchangeRate,
      amountUsd: input.amountUsd,
      amountTjs: input.amountTjs,
      balanceAfter: after.balance,
      purpose: `Платёж по договору ${input.contractNumber}`,
      status: "posted",
      paymentId: input.paymentId,
    },
  });
  return account.id;
}

/** Cash orders that return a buyer's money after termination carry this id prefix and the contract id. */
export const REFUND_PREFIX = "cash-refund-";

/** Money the buyer paid on a contract and has not yet been given back: posted payments minus posted refunds. */
export async function refundableOf(db: Db, tenantId: string, contractId: string): Promise<{ paid: number; refunded: number; left: number }> {
  const [paid, refunded] = await Promise.all([
    db.clientPayment.aggregate({ where: { tenantId, contractId, status: "posted" }, _sum: { amount: true } }),
    db.cashTransaction.aggregate({
      where: { tenantId, contractId, status: "posted", type: "expense", id: { startsWith: REFUND_PREFIX } },
      _sum: { amount: true },
    }),
  ]);
  const paidSum = Math.round(Number(paid._sum.amount ?? 0) * 100) / 100;
  const refundedSum = Math.round(Number(refunded._sum.amount ?? 0) * 100) / 100;
  return { paid: paidSum, refunded: refundedSum, left: Math.round((paidSum - refundedSum) * 100) / 100 };
}

/**
 * A payment of a terminated contract cannot be cancelled once its money went back to the buyer: the books would show
 * more returned than received. Called after the payment is marked liquidated, inside the same transaction.
 */
export async function assertRefundsCovered(db: Db, tenantId: string, contractId: string | null): Promise<void> {
  if (!contractId) return;
  const { left } = await refundableOf(db, tenantId, contractId);
  if (left < -0.001) {
    throw new ConflictException("По договору покупателю уже возвращены деньги: сначала ликвидируйте ордер возврата");
  }
}
