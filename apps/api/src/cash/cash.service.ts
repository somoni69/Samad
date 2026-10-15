import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { equivalents, round2 } from "@wedom/shared";
import { newId } from "../common/ids";
import { conflict, latestRate, stamp, writeAudit, writeNotification, ruleActive } from "../common/ledger";
import { requireTenantId } from "../common/tenant";
import type { CreateAccountDto, CreateCategoryDto, CreateRateDto, PostCashDto } from "./cash.dto";
import { toPlain } from "../common/plain";

@Injectable()
export class CashService {
  async list(): Promise<unknown> {
    const [accounts, categories, transactions, rates] = await Promise.all([
      prisma.account.findMany({ orderBy: { name: "asc" } }),
      prisma.cashCategory.findMany({ orderBy: { name: "asc" } }),
      prisma.cashTransaction.findMany({
        orderBy: [{ txDate: "desc" }, { number: "desc" }],
      }),
      prisma.exchangeRate.findMany({ orderBy: { effectiveFrom: "desc" } }),
    ]);
    return toPlain({ accounts, categories, transactions, rates });
  }

  async liquidate(id: string, reason: string, actor: string): Promise<unknown> {
    const text = reason.trim();
    const result = await prisma.$transaction(async (tx) => {
      const row = await tx.cashTransaction.findUnique({ where: { id } });
      if (!row) throw new NotFoundException("Cash transaction not found");
      const claimed = await tx.cashTransaction.updateMany({
        where: { id, status: { not: "liquidated" } },
        data: { status: "liquidated", liquidationReason: text, liquidatedBy: actor },
      });
      if (claimed.count === 0) conflict("Cash transaction");

      // Storno of the balance, same rules as demoStore.liquidateCash.
      if (row.type === "income") {
        await tx.account.updateMany({ where: { id: row.accountId }, data: { balance: { decrement: row.amount } } });
      } else if (row.type === "expense" || row.type === "transfer" || row.type === "exchange") {
        await tx.account.updateMany({ where: { id: row.accountId }, data: { balance: { increment: row.amount } } });
      }
      if ((row.type === "transfer" || row.type === "exchange") && row.counterAccountId) {
        const incoming =
          row.type === "exchange" ? (row.currency === "USD" ? row.amountTjs : row.amountUsd) : row.amount;
        await tx.account.updateMany({ where: { id: row.counterAccountId }, data: { balance: { decrement: incoming } } });
      }

      await writeAudit(tx, row.tenantId, actor, "liquidate_cash", "cash", id, text);
      if (await ruleActive(tx, row.tenantId, "cash_order_liquidated")) {
        await writeNotification(tx, row.tenantId, actor, "Ликвидирован кассовый ордер", `${row.number}: ${text}`, "/app/cashbox");
      }
      return tx.cashTransaction.findUniqueOrThrow({ where: { id } });
    });
    return toPlain(result);
  }

  /** Port of demoStore.postCash (balances per type, balanceAfter, large income/expense notifications). */
  async post(body: PostCashDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const account = await tx.account.findUnique({ where: { id: body.accountId } });
      if (!account) throw new NotFoundException("Account not found");
      const tenantId = account.tenantId;
      const twoSided = body.type === "transfer" || body.type === "exchange";
      const counterId = body.counterAccountId || null;
      if (twoSided && !counterId) throw new BadRequestException("Counter account is required for transfer/exchange");
      const target = counterId ? await tx.account.findUnique({ where: { id: counterId } }) : null;
      if (counterId && !target) throw new NotFoundException("Counter account not found");

      const rate = await latestRate(tx, tenantId);
      const eq = equivalents(body.amount, body.currency, rate);
      if (body.type === "expense") {
        await tx.account.update({ where: { id: account.id }, data: { balance: { decrement: body.amount } } });
      } else if (body.type === "income") {
        await tx.account.update({ where: { id: account.id }, data: { balance: { increment: body.amount } } });
      } else if (target) {
        const incoming = body.type === "exchange" ? (body.currency === "USD" ? eq.tjs : eq.usd) : body.amount;
        await tx.account.update({ where: { id: account.id }, data: { balance: { decrement: body.amount } } });
        await tx.account.update({ where: { id: target.id }, data: { balance: { increment: incoming } } });
      }
      const after = await tx.account.findUniqueOrThrow({ where: { id: account.id } });

      let seq = (await tx.cashTransaction.count({ where: { tenantId } })) + 1;
      let number = `КО-${String(seq).padStart(4, "0")}`;
      while (await tx.cashTransaction.findFirst({ where: { tenantId, number }, select: { id: true } })) {
        seq += 1;
        number = `КО-${String(seq).padStart(4, "0")}`;
      }
      const created = await tx.cashTransaction.create({
        data: {
          id: newId("cash"),
          tenantId,
          number,
          txDate: body.txDate,
          type: body.type,
          accountId: account.id,
          counterAccountId: counterId,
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
  async addRate(body: CreateRateDto, actor: string, email: string): Promise<unknown> {
    const tenantId = await requireTenantId();
    const buy = body.buyUsdToTjs;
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

  async addAccount(body: CreateAccountDto): Promise<unknown> {
    const tenantId = await requireTenantId();
    const row = await prisma.account.create({
      data: { id: newId("acc"), tenantId, name: body.name, type: body.type, currency: body.currency, balance: 0 },
    });
    return toPlain(row);
  }

  async addCategory(body: CreateCategoryDto): Promise<unknown> {
    const tenantId = await requireTenantId();
    const row = await prisma.cashCategory.create({
      data: { id: newId("cat"), tenantId, name: body.name, kind: body.kind, parentId: null },
    });
    return toPlain(row);
  }
}
