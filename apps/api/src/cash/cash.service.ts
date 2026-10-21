import { BadRequestException, Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { equivalents, formatMoney, round2 } from "@wedom/shared";
import { newId } from "../common/ids";
import {
  alreadyLiquidated,
  nextCashNumber,
  rateOnDate,
  reallocateContract,
  reverseCashOrder,
  ruleActive,
  settleContract,
  stamp,
  writeAudit,
  writeNotification,
} from "../common/ledger";
import {
  ownedAccount,
  ownedCashOrder,
  ownedCategory,
  ownedCounterparty,
  ownedProject,
  tenantUnitIds,
} from "../common/tenant-scope";
import type { CreateAccountDto, CreateCategoryDto, CreateRateDto, PostCashDto } from "./cash.dto";
import { toPlain } from "../common/plain";

type CashAccount = Awaited<ReturnType<typeof ownedAccount>>;

@Injectable()
export class CashService {
  async list(tenantId: string): Promise<unknown> {
    const [accounts, categories, transactions, rates] = await Promise.all([
      prisma.account.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
      prisma.cashCategory.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
      prisma.cashTransaction.findMany({ where: { tenantId }, orderBy: [{ txDate: "desc" }, { number: "desc" }] }),
      prisma.exchangeRate.findMany({ where: { tenantId }, orderBy: { effectiveFrom: "desc" } }),
    ]);
    return toPlain({ accounts, categories, transactions, rates });
  }

  /**
   * demoStore.liquidateCash. The order is the cash leg of a payment or of a payroll payout, so cancelling it cancels
   * that record too; the balance itself is corrected once, inside reverseCashOrder.
   */
  async liquidate(tenantId: string, id: string, reason: string, actor: string): Promise<unknown> {
    const text = reason.trim();
    if (!text) throw new BadRequestException("Нужна причина ликвидации");
    const result = await prisma.$transaction(async (tx) => {
      const order = await ownedCashOrder(tx, tenantId, id);
      if (order.status === "liquidated") alreadyLiquidated("Кассовый ордер");
      if (order.id.startsWith("cash-inv-")) {
        throw new BadRequestException("Оплата накладной сторнируется вместе с накладной: откройте раздел «Накладные»");
      }
      await reverseCashOrder(tx, order, text, actor);

      if (order.paymentId?.startsWith("housing:")) {
        const chargeId = order.paymentId.slice("housing:".length);
        const charge = await tx.housingCharge.findFirst({
          where: { id: chargeId, unitId: { in: await tenantUnitIds(tx, tenantId) } },
        });
        if (charge) {
          await tx.housingCharge.update({
            where: { id: charge.id },
            data: { paid: round2(Math.max(0, Number(charge.paid) - Number(order.amount))) },
          });
        }
      }

      if (order.paymentId) {
        const payment = await tx.clientPayment.findFirst({ where: { id: order.paymentId, tenantId } });
        if (payment && payment.status !== "liquidated") {
          await tx.clientPayment.update({
            where: { id: payment.id },
            data: { status: "liquidated", liquidationReason: text, liquidatedBy: actor, liquidatedAt: stamp() },
          });
          if (payment.contractId) {
            await reallocateContract(tx, payment.contractId);
            await settleContract(tx, payment.contractId);
          }
        }
      }
      if (order.id.startsWith("cash-payr-")) {
        await tx.payrollItem.updateMany({ where: { id: order.id.slice("cash-payr-".length), tenantId }, data: { paid: false } });
      }

      await writeAudit(tx, tenantId, actor, "liquidate_cash", "cash", id, text);
      if (await ruleActive(tx, tenantId, "cash_order_liquidated")) {
        await writeNotification(tx, tenantId, actor, "Ликвидирован кассовый ордер", `${order.number}: ${text}`, "/app/cashbox");
      }
      return tx.cashTransaction.findUniqueOrThrow({ where: { id } });
    });
    return toPlain(result);
  }

  /** Port of demoStore.postCash: currency and counter-account rules, no overdraft, balanceAfter, rule notifications. */
  async post(tenantId: string, body: PostCashDto, actor: string): Promise<unknown> {
    if (!(body.amount > 0)) throw new BadRequestException("Сумма должна быть больше нуля");
    const twoSided = body.type === "transfer" || body.type === "exchange";
    const result = await prisma.$transaction(async (tx) => {
      const account = await ownedAccount(tx, tenantId, body.accountId);
      if (account.currency !== body.currency) {
        throw new BadRequestException(`Счёт «${account.name}» в ${account.currency}, операция в ${body.currency}`);
      }
      let target: CashAccount | null = null;
      if (twoSided) {
        if (!body.counterAccountId) throw new BadRequestException("Выберите второй счёт");
        if (body.counterAccountId === account.id) throw new BadRequestException("Счета операции должны различаться");
        target = await ownedAccount(tx, tenantId, body.counterAccountId);
        if (body.type === "exchange" && target.currency === account.currency) {
          throw new BadRequestException("Обмен возможен только между счетами в разных валютах");
        }
        if (body.type === "transfer" && target.currency !== account.currency) {
          throw new BadRequestException("Перевод возможен только между счетами в одной валюте");
        }
      }
      const balance = Number(account.balance);
      if ((body.type === "expense" || twoSided) && balance < body.amount - 0.001) {
        throw new BadRequestException(`Недостаточно средств: на счёте ${formatMoney(balance, account.currency)}`);
      }
      if (body.projectId) await ownedProject(tx, tenantId, body.projectId);
      if (body.categoryId) await ownedCategory(tx, tenantId, body.categoryId);
      if (body.counterpartyId) await ownedCounterparty(tx, tenantId, body.counterpartyId);

      const rate = await rateOnDate(tx, tenantId, body.txDate);
      const eq = equivalents(body.amount, body.currency, rate);
      if (body.type === "income") {
        await tx.account.update({ where: { id: account.id }, data: { balance: { increment: body.amount } } });
      } else {
        await tx.account.update({ where: { id: account.id }, data: { balance: { decrement: body.amount } } });
      }
      if (target) {
        const incoming = body.type === "exchange" ? (body.currency === "USD" ? eq.tjs : eq.usd) : body.amount;
        await tx.account.update({ where: { id: target.id }, data: { balance: { increment: incoming } } });
      }
      const after = await tx.account.findUniqueOrThrow({ where: { id: account.id }, select: { balance: true } });

      const created = await tx.cashTransaction.create({
        data: {
          id: newId("cash"),
          tenantId,
          number: await nextCashNumber(tx, tenantId),
          txDate: body.txDate,
          type: body.type,
          accountId: account.id,
          counterAccountId: target?.id ?? null,
          projectId: body.projectId || null,
          categoryId: body.categoryId || null,
          contractId: null,
          counterpartyId: body.counterpartyId || null,
          currency: body.currency,
          amount: body.amount,
          exchangeRate: rate,
          amountUsd: eq.usd,
          amountTjs: eq.tjs,
          balanceAfter: after.balance,
          purpose: body.purpose,
          status: "posted",
        },
      });

      const eventType = body.type === "expense" ? "large_expense" : body.type === "income" ? "large_income" : null;
      if (eventType) {
        const rule = await tx.alertRule.findFirst({ where: { tenantId, eventType, active: true } });
        if (rule?.thresholdUsd != null && eq.usd >= Number(rule.thresholdUsd)) {
          await writeNotification(
            tx, tenantId, actor,
            body.type === "expense" ? "Крупный расход" : "Крупный приход",
            body.purpose,
            body.type === "expense" ? "/app/cashbox" : "/app/receipts",
          );
        }
      }
      return created;
    });
    return toPlain(result);
  }

  /** Port of demoStore.addExchangeRate (including the sell-rate formula) with an audit row. */
  async addRate(tenantId: string, body: CreateRateDto, actor: string, email: string): Promise<unknown> {
    const buy = body.buyUsdToTjs;
    if (!(buy > 0)) throw new BadRequestException("Курс должен быть больше нуля");
    const sell = round2(1 / buy) === 0 ? 0.09 : round2(10000 / buy) / 10000;
    const result = await prisma.$transaction(async (tx) => {
      const id = `fx-${Date.now().toString(36)}`;
      const row = await tx.exchangeRate.create({
        data: { id, tenantId, effectiveFrom: stamp(), buyUsdToTjs: buy, sellTjsToUsd: sell, createdBy: email },
      });
      await writeAudit(tx, tenantId, actor, "exchange_rate", "rate", id, null);
      return row;
    });
    return toPlain(result);
  }

  async addAccount(tenantId: string, body: CreateAccountDto): Promise<unknown> {
    const row = await prisma.account.create({
      data: { id: newId("acc"), tenantId, name: body.name, type: body.type, currency: body.currency, balance: 0 },
    });
    return toPlain(row);
  }

  async addCategory(tenantId: string, body: CreateCategoryDto): Promise<unknown> {
    const row = await prisma.cashCategory.create({
      data: { id: newId("cat"), tenantId, name: body.name, kind: body.kind, parentId: null },
    });
    return toPlain(row);
  }
}
