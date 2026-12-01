import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import {
  CASH_TYPE_NAMES,
  equivalents,
  exchangeLegs,
  formatMoney,
  formatRate,
  housingChargeOfOrder,
  payrollRowOfOrder,
  rateNote,
  rateSpreadProblem,
  round2,
  round8,
  sellOf,
  sellQuoteOf,
  type Currency,
} from "@wedom/shared";
import { isFutureDate } from "../common/clock";
import { newId } from "../common/ids";
import {
  alreadyLiquidated,
  assertRefundsCovered,
  nextCashNumber,
  quotesOnDate,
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
  ownedRate,
  tenantUnitIds,
} from "../common/tenant-scope";
import type {
  CreateAccountDto,
  CreateCategoryDto,
  CreateRateDto,
  PostCashDto,
  UpdateAccountDto,
  UpdateCashDto,
  UpdateCategoryDto,
  UpdateRateDto,
} from "./cash.dto";
import { toPlain } from "../common/plain";

type CashAccount = Awaited<ReturnType<typeof ownedAccount>>;

type JournalAccount = { id: string; currency: string; balance: unknown };

type JournalOrder = {
  id: string;
  number: string;
  txDate: string;
  type: string;
  status: string;
  currency: string;
  amount: unknown;
  amountUsd: unknown;
  amountTjs: unknown;
  accountId: string;
  counterAccountId: string | null;
  balanceAfter: unknown;
  counterBalanceAfter?: unknown;
};

/** What one order moved on one account, in that account's currency. A liquidated order moved nothing anywhere. */
function movementOf(tx: JournalOrder, account: JournalAccount): number {
  const amount = Number(tx.amount);
  if (tx.status !== "posted") return 0;
  if (tx.accountId === account.id) return tx.type === "income" ? amount : -amount;
  if (tx.counterAccountId === account.id) {
    if (tx.type === "transfer") return amount;
    if (tx.type === "exchange") return account.currency === "USD" ? Number(tx.amountUsd) : Number(tx.amountTjs);
  }
  return 0;
}

const journalOrder = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * balanceAfter is the snapshot taken while posting, so after a liquidation or an order entered backdated every later
 * row on that account shows a remainder that no longer exists. The journal is a report, so the remainder is rebuilt
 * here from the orders themselves: what the account opened with, plus the running total in journal order.
 */
function rebuildJournalRemainders(accounts: JournalAccount[], transactions: JournalOrder[]): void {
  const ordered = [...transactions].sort(
    (a, b) => journalOrder(a.txDate, b.txDate) || journalOrder(a.number, b.number) || journalOrder(a.id, b.id),
  );
  const running = new Map<string, number>();
  for (const account of accounts) {
    const moved = ordered.reduce((sum, tx) => round2(sum + movementOf(tx, account)), 0);
    running.set(account.id, round2(Number(account.balance) - moved));
  }
  for (const tx of ordered) {
    const main = accounts.find((row) => row.id === tx.accountId) ?? null;
    const counter = tx.counterAccountId ? accounts.find((row) => row.id === tx.counterAccountId) ?? null : null;
    // A transfer or an exchange moves both accounts, but only the main one owns the row's remainder.
    for (const account of [main, counter]) {
      if (!account) continue;
      running.set(account.id, round2(running.get(account.id)! + movementOf(tx, account)));
    }
    if (main) tx.balanceAfter = running.get(main.id);
    // The counter account's remainder is tracked too, so a journal filtered by that account can show its own balance.
    if (counter) tx.counterBalanceAfter = running.get(counter.id);
  }
}

@Injectable()
export class CashService {
  async list(tenantId: string): Promise<unknown> {
    const [accounts, categories, transactions, rates] = await Promise.all([
      prisma.account.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
      prisma.cashCategory.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
      prisma.cashTransaction.findMany({ where: { tenantId }, orderBy: [{ txDate: "desc" }, { number: "desc" }] }),
      prisma.exchangeRate.findMany({ where: { tenantId }, orderBy: { effectiveFrom: "desc" } }),
    ]);
    rebuildJournalRemainders(accounts, transactions);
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
      // Only the session that flipped the order status runs the side effects, so a double click cannot roll back the
      // housing charge or the payment twice.
      if (!(await reverseCashOrder(tx, order, text, actor))) alreadyLiquidated("Кассовый ордер");

      const chargeId = housingChargeOfOrder(order);
      if (chargeId) {
        // The decrement is computed by the database: two orders of one charge liquidated at once used to read the same
        // «paid», and one of the two reductions was lost.
        const amount = Number(order.amount);
        const scope = { id: chargeId, unitId: { in: await tenantUnitIds(tx, tenantId) } };
        const lowered = await tx.housingCharge.updateMany({ where: { ...scope, paid: { gte: amount } }, data: { paid: { decrement: amount } } });
        if (lowered.count === 0) await tx.housingCharge.updateMany({ where: scope, data: { paid: 0 } });
      }

      if (order.paymentId) {
        const payment = await tx.clientPayment.findFirst({ where: { id: order.paymentId, tenantId } });
        if (payment && payment.status !== "liquidated") {
          await tx.clientPayment.update({
            where: { id: payment.id },
            data: { status: "liquidated", liquidationReason: text, liquidatedBy: actor, liquidatedAt: stamp() },
          });
          await assertRefundsCovered(tx, tenantId, payment.contractId);
          if (payment.contractId) {
            await reallocateContract(tx, payment.contractId);
            await settleContract(tx, payment.contractId);
          }
        }
      }
      const payrollRowId = payrollRowOfOrder(order);
      if (payrollRowId) {
        await tx.payrollItem.updateMany({ where: { id: payrollRowId, tenantId }, data: { paid: false } });
      }

      await writeAudit(tx, tenantId, actor, "liquidate_cash", "cash", id, text);
      if (await ruleActive(tx, tenantId, "cash_order_liquidated")) {
        await writeNotification(tx, tenantId, actor, "Ликвидирован кассовый ордер", `${order.number}: ${text}`, "/crm/cashbox");
      }
      return tx.cashTransaction.findUniqueOrThrow({ where: { id } });
    });
    return toPlain(result);
  }

  /**
   * Only the descriptive part of a manual order may change. Amount, accounts and type stay fixed once posted;
   * orders generated by an invoice, payment, payroll or housing charge are edited through their own document.
   */
  async updateOrder(tenantId: string, id: string, body: UpdateCashDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const order = await ownedCashOrder(tx, tenantId, id);
      if (order.status === "liquidated") throw new ConflictException("Ликвидированный ордер нельзя изменить");
      if (order.paymentId || /^cash-(inv|payr|house|refund)-/.test(order.id)) {
        throw new BadRequestException("Ордер создан документом — измените сам документ");
      }
      const categoryId = body.categoryId === undefined ? undefined : body.categoryId?.trim() || null;
      if (categoryId) {
        const category = await ownedCategory(tx, tenantId, categoryId);
        if ((order.type === "income" || order.type === "expense") && category.kind !== order.type) {
          throw new BadRequestException("Статья не подходит к типу ордера");
        }
      }
      const projectId = body.projectId === undefined ? undefined : body.projectId?.trim() || null;
      if (projectId) await ownedProject(tx, tenantId, projectId);
      const counterpartyId = body.counterpartyId === undefined ? undefined : body.counterpartyId?.trim() || null;
      if (counterpartyId) await ownedCounterparty(tx, tenantId, counterpartyId);

      const updated = await tx.cashTransaction.update({
        where: { id },
        data: {
          ...(body.purpose !== undefined ? { purpose: body.purpose } : {}),
          ...(projectId !== undefined ? { projectId } : {}),
          ...(categoryId !== undefined ? { categoryId } : {}),
          ...(counterpartyId !== undefined ? { counterpartyId } : {}),
        },
      });
      await writeAudit(tx, tenantId, actor, "update_cash", "cash", id, order.number);
      return updated;
    });
    return toPlain(result);
  }

  /** Port of demoStore.postCash: currency and counter-account rules, no overdraft, balanceAfter, rule notifications. */
  async post(tenantId: string, body: PostCashDto, actor: string): Promise<unknown> {
    if (!(body.amount > 0)) throw new BadRequestException("Сумма должна быть больше нуля");
    if (isFutureDate(body.txDate)) throw new BadRequestException("Дата ордера не может быть в будущем");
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
      if (body.categoryId) {
        const category = await ownedCategory(tx, tenantId, body.categoryId);
        if ((body.type === "income" || body.type === "expense") && category.kind !== body.type) {
          throw new BadRequestException("Статья не подходит к типу ордера");
        }
      }
      if (body.counterpartyId) await ownedCounterparty(tx, tenantId, body.counterpartyId);

      const quotes = await quotesOnDate(tx, tenantId, body.txDate);
      const eq = equivalents(body.amount, body.currency, quotes.buy);
      // An exchange is a trade, not a valuation (exchangeLegs, shared with the demo and the form's preview): dollars
      // into somoni at the buy price, somoni into dollars at the sell price; the row keeps the traded price.
      const legs = body.type === "exchange" ? exchangeLegs(body.amount, body.currency, quotes) : null;
      const rate = legs ? legs.rate : quotes.buy;
      const usd = legs ? legs.usd : eq.usd;
      if (body.type === "income") {
        await tx.account.update({ where: { id: account.id }, data: { balance: { increment: body.amount } } });
      } else {
        // The limit is part of the write itself: a check-then-decrement lets two sessions overdraw the same account.
        const spent = await tx.account.updateMany({
          where: { id: account.id, tenantId, balance: { gte: body.amount } },
          data: { balance: { decrement: body.amount } },
        });
        if (spent.count === 0) {
          throw new BadRequestException(`Недостаточно средств: на счёте ${formatMoney(balance, account.currency)}`);
        }
      }
      const incoming = legs ? legs.incoming : body.amount;
      if (target) {
        await tx.account.update({ where: { id: target.id }, data: { balance: { increment: incoming } } });
      }
      const after = await tx.account.findUniqueOrThrow({ where: { id: account.id }, select: { balance: true } });

      const number = await nextCashNumber(tx, tenantId);
      const created = await tx.cashTransaction.create({
        data: {
          id: newId("cash"),
          tenantId,
          number,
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
          amountUsd: usd,
          amountTjs: eq.tjs,
          balanceAfter: after.balance,
          purpose: body.purpose,
          status: "posted",
        },
      });
      // Who posted what: an order typed by hand had no line in the journal of actions.
      const money = formatMoney(body.amount, body.currency as Currency);
      const what =
        body.type === "exchange" && target
          ? `${money} «${account.name}» → ${formatMoney(incoming, target.currency as Currency)} «${target.name}» по ${formatRate(rate)} с. за 1 $`
          : body.type === "transfer" && target
            ? `${money} «${account.name}» → «${target.name}»`
            : `${money} ${body.type === "income" ? "на" : "с"} «${account.name}»`;
      const purpose = body.purpose.length > 80 ? `${body.purpose.slice(0, 79)}…` : body.purpose;
      await writeAudit(tx, tenantId, actor, "post_cash", "cash", created.id, `${number} · ${CASH_TYPE_NAMES[body.type]}: ${what} · ${purpose}`);

      const eventType = body.type === "expense" ? "large_expense" : body.type === "income" ? "large_income" : null;
      if (eventType) {
        const rule = await tx.alertRule.findFirst({ where: { tenantId, eventType, active: true } });
        if (rule?.thresholdUsd != null && eq.usd >= Number(rule.thresholdUsd)) {
          await writeNotification(
            tx, tenantId, actor,
            body.type === "expense" ? "Крупный расход" : "Крупный приход",
            body.purpose,
            body.type === "expense" ? "/crm/cashbox" : "/crm/receipts",
          );
        }
      }
      return created;
    });
    return toPlain(result);
  }

  /** Port of demoStore.addExchangeRate with an audit row: without a sell price dollars are sold at the buy price. */
  async addRate(tenantId: string, body: CreateRateDto, actor: string, email: string): Promise<unknown> {
    const buy = body.buyUsdToTjs;
    if (!(buy > 0)) throw new BadRequestException("Курс должен быть больше нуля");
    const sell = this.sellQuote(buy, body);
    const spread = rateSpreadProblem(buy, sell);
    if (spread) throw new BadRequestException(spread);
    const result = await prisma.$transaction(async (tx) => {
      const id = `fx-${Date.now().toString(36)}`;
      const row = await tx.exchangeRate.create({
        data: { id, tenantId, effectiveFrom: stamp(), buyUsdToTjs: buy, sellTjsToUsd: sell, createdBy: email },
      });
      await writeAudit(tx, tenantId, actor, "exchange_rate", "rate", id, rateNote(buy, sell));
      return row;
    });
    return toPlain(result);
  }

  /**
   * Only the rate in effect is corrected (a typo just entered). An archived rate has already priced documents: changing
   * it rewrote the history the journal shows. A sell price left out keeps the office's own; it used to fall back to
   * the mirror of the buy price and silently drop the spread.
   */
  async updateRate(tenantId: string, id: string, body: UpdateRateDto, actor: string): Promise<unknown> {
    const buy = body.buyUsdToTjs;
    const wantsSell = body.sellUsdToTjs !== undefined || body.sellTjsToUsd !== undefined;
    if (buy === undefined && !wantsSell) throw new BadRequestException("Нужен новый курс");
    if (buy !== undefined && !(buy > 0)) throw new BadRequestException("Курс должен быть больше нуля");
    const result = await prisma.$transaction(async (tx) => {
      const current = await ownedRate(tx, tenantId, id);
      const live = await this.liveRate(tx, tenantId);
      if (live?.id !== id) throw new ConflictException("Архивный курс не меняют: по нему уже посчитаны документы. Внесите новый курс");
      const nextBuy = buy ?? Number(current.buyUsdToTjs);
      const nextSell = wantsSell ? this.sellQuote(nextBuy, body) : Number(current.sellTjsToUsd);
      const spread = rateSpreadProblem(nextBuy, nextSell);
      if (spread) throw new BadRequestException(spread);
      const row = await tx.exchangeRate.update({ where: { id }, data: { buyUsdToTjs: nextBuy, sellTjsToUsd: nextSell } });
      await writeAudit(
        tx,
        tenantId,
        actor,
        "update_rate",
        "rate",
        id,
        `${rateNote(Number(current.buyUsdToTjs), Number(current.sellTjsToUsd))} → ${rateNote(nextBuy, nextSell)}`,
      );
      return row;
    });
    return toPlain(result);
  }

  /** The sell quote from a body: a price in somoni per dollar, the stored quote itself, or the mirror of the buy price. */
  private sellQuote(buy: number, body: { sellUsdToTjs?: number; sellTjsToUsd?: number }): number {
    if (body.sellUsdToTjs !== undefined) {
      if (!(body.sellUsdToTjs > 0)) throw new BadRequestException("Курс продажи должен быть больше нуля");
      return sellQuoteOf(body.sellUsdToTjs);
    }
    if (body.sellTjsToUsd !== undefined) {
      if (!(body.sellTjsToUsd > 0)) throw new BadRequestException("Курс продажи должен быть больше нуля");
      return round8(body.sellTjsToUsd);
    }
    return sellOf(buy);
  }

  /** The quote in effect today: the last one entered up to the end of the day. */
  private liveRate(db: Parameters<typeof ownedRate>[0], tenantId: string) {
    return db.exchangeRate.findFirst({
      where: { tenantId, effectiveFrom: { lte: `${stamp().slice(0, 10)}T23:59:59` } },
      orderBy: [{ effectiveFrom: "desc" }, { id: "desc" }],
    });
  }

  /** Documents already posted carry their own snapshot, but removing the live quote would price the next one wrongly. */
  async removeRate(tenantId: string, id: string, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const rate = await ownedRate(tx, tenantId, id);
      const live = await this.liveRate(tx, tenantId);
      if (live?.id === id) throw new ConflictException("Действующий курс удалить нельзя — измените его или внесите новый");
      await tx.exchangeRate.delete({ where: { id } });
      await writeAudit(
        tx,
        tenantId,
        actor,
        "delete_rate",
        "rate",
        id,
        `${rate.effectiveFrom.slice(0, 16).replace("T", " ")}: ${rateNote(Number(rate.buyUsdToTjs), Number(rate.sellTjsToUsd))}`,
      );
      return { id };
    });
  }

  async addAccount(tenantId: string, body: CreateAccountDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const clash = await tx.account.findFirst({ where: { tenantId, name: body.name }, select: { id: true } });
      if (clash) throw new ConflictException(`Счёт «${body.name}» уже есть`);
      const row = await tx.account.create({
        data: { id: newId("acc"), tenantId, name: body.name, type: body.type, currency: body.currency, balance: 0 },
      });
      await writeAudit(tx, tenantId, actor, "add_account", "account", row.id, body.name);
      return row;
    });
    return toPlain(result);
  }

  async updateAccount(tenantId: string, id: string, body: UpdateAccountDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const account = await ownedAccount(tx, tenantId, id);
      if (body.name && body.name !== account.name) {
        const clash = await tx.account.findFirst({ where: { tenantId, name: body.name, id: { not: id } }, select: { id: true } });
        if (clash) throw new ConflictException(`Счёт «${body.name}» уже есть`);
      }
      if (body.currency && body.currency !== account.currency) {
        const used = await tx.cashTransaction.count({
          where: { tenantId, OR: [{ accountId: id }, { counterAccountId: id }] },
        });
        if (used > 0 || Number(account.balance) !== 0) {
          throw new ConflictException("Валюту можно изменить только у счёта без операций и с нулевым остатком");
        }
      }
      const updated = await tx.account.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.type !== undefined ? { type: body.type } : {}),
          ...(body.currency !== undefined ? { currency: body.currency } : {}),
        },
      });
      await writeAudit(tx, tenantId, actor, "update_account", "account", id, updated.name);
      return updated;
    });
    return toPlain(result);
  }

  /** A non-empty account is not deleted: money would disappear from the balance sheet without a trace. */
  async removeAccount(tenantId: string, id: string, actor: string): Promise<unknown> {
    await prisma.$transaction(async (tx) => {
      const account = await ownedAccount(tx, tenantId, id);
      if (Number(account.balance) !== 0) {
        throw new ConflictException(`На счёте остаток ${formatMoney(Number(account.balance), account.currency as "USD" | "TJS")}: сначала обнулите его`);
      }
      const used = await tx.cashTransaction.count({
        where: { tenantId, OR: [{ accountId: id }, { counterAccountId: id }] },
      });
      if (used > 0) throw new ConflictException("По счёту есть кассовые операции: удаление невозможно");
      await tx.account.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_account", "account", id, account.name);
    });
    return { id };
  }

  async addCategory(tenantId: string, body: CreateCategoryDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const clash = await tx.cashCategory.findFirst({
        where: { tenantId, kind: body.kind, name: body.name },
        select: { id: true },
      });
      if (clash) throw new ConflictException(`Статья «${body.name}» уже есть`);
      const row = await tx.cashCategory.create({
        data: { id: newId("cat"), tenantId, name: body.name, kind: body.kind, parentId: null },
      });
      await writeAudit(tx, tenantId, actor, "add_category", "category", row.id, body.name);
      return row;
    });
    return toPlain(result);
  }

  async updateCategory(tenantId: string, id: string, body: UpdateCategoryDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const category = await ownedCategory(tx, tenantId, id);
      const name = body.name ?? category.name;
      const kind = body.kind ?? (category.kind as "income" | "expense");
      if (name !== category.name || kind !== category.kind) {
        const clash = await tx.cashCategory.findFirst({
          where: { tenantId, kind, name, id: { not: id } },
          select: { id: true },
        });
        if (clash) throw new ConflictException(`Статья «${name}» уже есть`);
      }
      if (kind !== category.kind) {
        const used = await tx.cashTransaction.count({ where: { tenantId, categoryId: id } });
        if (used > 0) throw new ConflictException("Статья уже используется в операциях: вид изменить нельзя");
      }
      const updated = await tx.cashCategory.update({
        where: { id },
        data: { name, kind },
      });
      await writeAudit(tx, tenantId, actor, "update_category", "category", id, name);
      return updated;
    });
    return toPlain(result);
  }

  async removeCategory(tenantId: string, id: string, actor: string): Promise<unknown> {
    await prisma.$transaction(async (tx) => {
      const category = await ownedCategory(tx, tenantId, id);
      const used = await tx.cashTransaction.count({ where: { tenantId, categoryId: id } });
      if (used > 0) throw new ConflictException("Статья используется в операциях: удаление невозможно");
      await tx.cashCategory.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_category", "category", id, category.name);
    });
    return { id };
  }
}
