import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";

const ACTOR = "api";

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
    return { accounts, categories, transactions, rates };
  }

  async liquidate(id: string, reason: string): Promise<unknown> {
    const tx = await prisma.cashTransaction.findUnique({ where: { id } });
    if (!tx) throw new NotFoundException("Cash transaction not found");
    return prisma.cashTransaction.update({
      where: { id },
      data: {
        status: "liquidated",
        liquidationReason: reason.trim(),
        liquidatedBy: ACTOR,
      },
    });
  }
}
