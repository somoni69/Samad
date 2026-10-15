import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { conflict, ruleActive, writeAudit, writeNotification } from "../common/ledger";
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
}
