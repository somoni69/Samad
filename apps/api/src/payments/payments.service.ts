import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { ACTOR, conflict, reallocateContract, ruleActive, stamp, writeAudit, writeNotification } from "../common/ledger";
import { toPlain } from "../common/plain";

@Injectable()
export class PaymentsService {
  async list(): Promise<unknown> {
    const rows = await prisma.clientPayment.findMany({
      orderBy: [{ paidAt: "desc" }, { id: "asc" }],
      include: {
        contract: { select: { id: true, number: true, status: true, currency: true } },
      },
    });
    return toPlain(rows);
  }

  async liquidate(id: string, reason: string): Promise<unknown> {
    const text = reason.trim();
    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.clientPayment.findUnique({ where: { id } });
      if (!payment) throw new NotFoundException("Payment not found");
      const claimed = await tx.clientPayment.updateMany({
        where: { id, status: { not: "liquidated" } },
        data: { status: "liquidated", liquidationReason: text, liquidatedBy: ACTOR, liquidatedAt: stamp() },
      });
      if (claimed.count === 0) conflict("Payment");

      const account = await tx.account.findFirst({
        where: { tenantId: payment.tenantId, currency: payment.currency, type: "cash" },
        orderBy: { id: "asc" },
      });
      if (account) {
        await tx.account.update({ where: { id: account.id }, data: { balance: { decrement: payment.amount } } });
      }

      if (payment.contractId) {
        const contract = await tx.contract.findUnique({ where: { id: payment.contractId } });
        if (contract && contract.status === "completed") {
          await tx.contract.update({ where: { id: contract.id }, data: { status: "active" } });
          await tx.unit.updateMany({ where: { id: contract.unitId }, data: { status: "installment" } });
        }
        await reallocateContract(tx, payment.contractId);
      }

      await writeAudit(tx, payment.tenantId, "liquidate_payment", "payment", id, text);
      if (await ruleActive(tx, payment.tenantId, "payment_liquidated")) {
        await writeNotification(tx, payment.tenantId, "Ликвидирован платёж", text, "/app/income");
      }
      return tx.clientPayment.findUniqueOrThrow({ where: { id } });
    });
    return toPlain(result);
  }
}
