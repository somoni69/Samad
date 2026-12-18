import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { equivalents, formatMoney, round2, sub2, type Currency } from "@wedom/shared";
import {
  alreadyLiquidated,
  nextCashNumber,
  postPaymentOrder,
  rateOnDate,
  reallocateContract,
  reverseCashOrder,
  ruleActive,
  settleContract,
  stamp,
  takeFromAccount,
  assertRefundsCovered,
  writeAudit,
  writeNotification,
} from "../common/ledger";
import { isFutureDate } from "../common/clock";
import { newId } from "../common/ids";
import { forRoles, notify, userOfEmployee } from "../common/notify";
import { toPlain } from "../common/plain";
import { ownedAccount, ownedContract, ownedPayment, type Db } from "../common/tenant-scope";
import type { CreatePaymentDto } from "./create-payment.dto";

/**
 * Account the payment and its cash order are booked to: the one chosen in the form (it must belong to the tenant and
 * be in the contract currency) or, by default, the first cash account in that currency.
 */
async function paymentAccount(db: Db, tenantId: string, accountId: string | undefined, currency: Currency) {
  if (accountId) {
    const account = await ownedAccount(db, tenantId, accountId);
    if (account.currency !== currency) {
      throw new BadRequestException(`Счёт «${account.name}» в ${account.currency}, платёж в ${currency}`);
    }
    return account;
  }
  const account = await db.account.findFirst({ where: { tenantId, currency, type: "cash" }, orderBy: { id: "asc" } });
  if (!account) throw new BadRequestException(`Нет кассового счёта в ${currency}. Добавьте его в справочнике «Счета».`);
  return account;
}

@Injectable()
export class PaymentsService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.clientPayment.findMany({
      where: { tenantId },
      orderBy: [{ paidAt: "desc" }, { id: "asc" }],
      include: {
        contract: { select: { id: true, number: true, status: true, currency: true } },
      },
    });
    return toPlain(rows);
  }

  /** The payment and its cash order are written together, then schedule and status follow. */
  async create(tenantId: string, body: CreatePaymentDto, actor: string): Promise<unknown> {
    if (!(body.amount > 0)) throw new BadRequestException("Сумма платежа должна быть больше нуля");
    if (isFutureDate(body.paidAt)) throw new BadRequestException("Дата платежа не может быть в будущем");
    const result = await prisma.$transaction(async (tx) => {
      const contract = await ownedContract(tx, tenantId, body.contractId);
      if (contract.status === "terminated") throw new ConflictException("Договор расторгнут: платежи не принимаются");
      // The remaining sum is an aggregate, so two parallel payments could both fit into it. One contract, one writer.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${contract.id}))`;
      // The down payment is carved out of the schedule principal when the contract is signed, so a second one would
      // be counted as settled money that no installment is ever credited against.
      if (body.paymentType === "down") {
        throw new BadRequestException("Первый взнос проводится при подписании договора: новый платёж проведите как рассрочку");
      }
      const currency = contract.currency as Currency;
      const paidAgg = await tx.clientPayment.aggregate({
        where: { contractId: contract.id, status: "posted" },
        _sum: { amount: true },
      });
      const remaining = Math.max(0, round2(sub2(Number(contract.totalAmount), Number(paidAgg._sum.amount ?? 0))));
      if (body.amount > remaining + 0.001) {
        throw new BadRequestException(`Сумма больше остатка по договору: осталось ${formatMoney(remaining, currency)}`);
      }
      const account = await paymentAccount(tx, tenantId, body.accountId, currency);
      const rate = await rateOnDate(tx, tenantId, body.paidAt);
      const eq = equivalents(body.amount, currency, rate);

      const payment = await tx.clientPayment.create({
        data: {
          id: newId("pay"),
          tenantId,
          contractId: contract.id,
          unitId: contract.unitId,
          clientId: contract.clientId,
          paidAt: body.paidAt,
          paymentType: body.paymentType,
          currency,
          amount: body.amount,
          exchangeRate: rate,
          amountUsd: eq.usd,
          amountTjs: eq.tjs,
          purpose: body.purpose.trim(),
          status: "posted",
        },
      });

      const unit = await tx.unit.findFirst({ where: { id: contract.unitId }, select: { projectId: true } });
      await postPaymentOrder(tx, tenantId, {
        paymentId: payment.id,
        paidAt: body.paidAt,
        currency,
        amount: body.amount,
        exchangeRate: rate,
        amountUsd: eq.usd,
        amountTjs: eq.tjs,
        contractId: contract.id,
        contractNumber: contract.number,
        projectId: unit?.projectId ?? null,
        accountId: account.id,
      });

      await reallocateContract(tx, contract.id);
      await settleContract(tx, contract.id);
      await writeAudit(tx, tenantId, actor, "post_payment", "payment", payment.id, `${contract.number}: ${formatMoney(body.amount, currency)}`);

      const rule = await tx.alertRule.findFirst({ where: { tenantId, eventType: "large_income", active: true } });
      if (rule?.thresholdUsd != null && eq.usd >= Number(rule.thresholdUsd)) {
        await writeNotification(tx, tenantId, actor, "Крупный приход", `Платёж ${formatMoney(eq.usd, "USD")} выше порога.`, "/crm/income");
      }
      await notify(tx, tenantId, {
        author: actor,
        title: "Платёж получен",
        body: `${contract.number}: ${formatMoney(body.amount, currency)}`,
        href: "/crm/income",
        audience: [...forRoles("director", "accountant"), ...(await userOfEmployee(tx, contract.managerId))],
      });
      return payment;
    });
    return toPlain(result);
  }

  /** Wording only: money, date and contract of a posted payment are fixed, a mistake in them is a liquidation. */
  async updatePurpose(tenantId: string, id: string, purpose: string, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const payment = await ownedPayment(tx, tenantId, id);
      if (payment.status === "liquidated") throw new ConflictException("Ликвидированный платёж нельзя изменить");
      const row = await tx.clientPayment.update({ where: { id }, data: { purpose } });
      await writeAudit(tx, tenantId, actor, "update_payment", "payment", id, purpose);
      return row;
    });
    return toPlain(result);
  }

  /** The storno runs through the linked cash order, so the balance changes once. */
  async liquidate(tenantId: string, id: string, reason: string, actor: string): Promise<unknown> {
    const text = reason.trim();
    if (!text) throw new BadRequestException("Нужна причина ликвидации");
    const result = await prisma.$transaction(async (tx) => {
      const payment = await ownedPayment(tx, tenantId, id);
      const claimed = await tx.clientPayment.updateMany({
        where: { id, status: { not: "liquidated" } },
        data: { status: "liquidated", liquidationReason: text, liquidatedBy: actor, liquidatedAt: stamp() },
      });
      if (claimed.count === 0) alreadyLiquidated("Платёж");
      await assertRefundsCovered(tx, tenantId, payment.contractId);

      const order = await tx.cashTransaction.findFirst({ where: { tenantId, paymentId: id } });
      if (order) {
        await reverseCashOrder(tx, order, text, actor);
      } else {
        // Seeded payments predate the cash-order link. Their money still has to leave the account as a document,
        // otherwise the journal and the balance disagree with no trace of why.
        const account = await tx.account.findFirst({
          where: { tenantId, currency: payment.currency, type: "cash" },
          orderBy: { id: "asc" },
        });
        if (account) {
          const amount = Number(payment.amount);
          const rate = await rateOnDate(tx, tenantId, payment.paidAt);
          const eq = equivalents(amount, payment.currency as Currency, rate);
          await takeFromAccount(tx, tenantId, account.id, amount, "Платёж нельзя ликвидировать");
          const after = await tx.account.findUniqueOrThrow({ where: { id: account.id }, select: { balance: true } });
          await tx.cashTransaction.create({
            data: {
              id: newId("cash-storno"),
              tenantId,
              number: await nextCashNumber(tx, tenantId),
              txDate: stamp().slice(0, 10),
              type: "expense",
              accountId: account.id,
              counterAccountId: null,
              projectId: null,
              categoryId: null,
              contractId: payment.contractId,
              counterpartyId: null,
              currency: payment.currency,
              amount,
              exchangeRate: rate,
              amountUsd: eq.usd,
              amountTjs: eq.tjs,
              balanceAfter: after.balance,
              purpose: `Сторно платежа ${payment.purpose} без кассового ордера`,
              status: "posted",
            },
          });
        }
      }

      if (payment.contractId) {
        await reallocateContract(tx, payment.contractId);
        await settleContract(tx, payment.contractId);
      }

      await writeAudit(tx, tenantId, actor, "liquidate_payment", "payment", id, text);
      if (await ruleActive(tx, tenantId, "payment_liquidated")) {
        await writeNotification(tx, tenantId, actor, "Ликвидирован платёж", text, "/crm/income");
      }
      return tx.clientPayment.findUniqueOrThrow({ where: { id } });
    });
    return toPlain(result);
  }
}
