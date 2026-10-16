import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { equivalents, sum2, type Currency } from "@wedom/shared";
import { conflict, latestRate, reallocateContract, ruleActive, stamp, writeAudit, writeNotification } from "../common/ledger";
import { newId } from "../common/ids";
import { forRoles, notify, userOfEmployee } from "../common/notify";
import { toPlain } from "../common/plain";
import type { CreatePaymentDto } from "./create-payment.dto";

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

  async create(body: CreatePaymentDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const contract = await tx.contract.findUnique({ where: { id: body.contractId } });
      if (!contract) throw new NotFoundException("Contract not found");
      if (contract.status === "terminated") throw new ConflictException("Contract is terminated");
      const rate = await latestRate(tx, contract.tenantId);
      const currency = contract.currency as Currency;
      const eq = equivalents(body.amount, currency, rate);

      const payment = await tx.clientPayment.create({
        data: {
          id: newId("pay"),
          tenantId: contract.tenantId,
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

      const account = await tx.account.findFirst({
        where: { tenantId: contract.tenantId, currency, type: "cash" },
        orderBy: { id: "asc" },
      });
      if (account) {
        await tx.account.update({ where: { id: account.id }, data: { balance: { increment: body.amount } } });
      }

      await reallocateContract(tx, contract.id);

      const posted = await tx.clientPayment.findMany({
        where: { contractId: contract.id, status: "posted" },
        select: { amount: true },
      });
      const paid = sum2(posted.map((row) => Number(row.amount)));
      if (paid >= Number(contract.totalAmount) - 0.001) {
        await tx.contract.update({ where: { id: contract.id }, data: { status: "completed" } });
        await tx.unit.updateMany({ where: { id: contract.unitId }, data: { status: "sold" } });
      }

      const rule = await tx.alertRule.findFirst({
        where: { tenantId: contract.tenantId, eventType: "large_income", active: true },
      });
      if (rule?.thresholdUsd != null && eq.usd >= Number(rule.thresholdUsd)) {
        await writeNotification(tx, contract.tenantId, actor, "Крупный приход", `Платёж ${eq.usd.toFixed(2)} USD выше порога.`, "/app/income");
      }
      await notify(tx, contract.tenantId, {
        author: actor,
        title: "Платёж получен",
        body: `${contract.number}: ${body.amount.toFixed(2)} ${currency}`,
        href: "/app/income",
        audience: [...forRoles("director", "accountant"), ...(await userOfEmployee(tx, contract.managerId))],
      });
      return payment;
    });
    return toPlain(result);
  }

  async liquidate(id: string, reason: string, actor: string): Promise<unknown> {
    const text = reason.trim();
    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.clientPayment.findUnique({ where: { id } });
      if (!payment) throw new NotFoundException("Payment not found");
      const claimed = await tx.clientPayment.updateMany({
        where: { id, status: { not: "liquidated" } },
        data: { status: "liquidated", liquidationReason: text, liquidatedBy: actor, liquidatedAt: stamp() },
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

      await writeAudit(tx, payment.tenantId, actor, "liquidate_payment", "payment", id, text);
      if (await ruleActive(tx, payment.tenantId, "payment_liquidated")) {
        await writeNotification(tx, payment.tenantId, actor, "Ликвидирован платёж", text, "/app/income");
      }
      return tx.clientPayment.findUniqueOrThrow({ where: { id } });
    });
    return toPlain(result);
  }
}
