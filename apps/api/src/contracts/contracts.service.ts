import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { buildEqualSchedule, equivalents, mul2, round2, sub2, type Currency } from "@wedom/shared";
import { forRoles, notify, userOfEmployee } from "../common/notify";
import { latestRate, reallocateContract, stamp, writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import type { CreateContractDto } from "./create-contract.dto";

@Injectable()
export class ContractsService {
  async list(): Promise<unknown> {
    const rows = await prisma.contract.findMany({
      orderBy: [{ signedDate: "desc" }, { number: "asc" }],
      include: {
        client: { select: { id: true, fullName: true, phone: true } },
      },
    });
    return toPlain(rows);
  }

  async get(id: string): Promise<unknown> {
    const contract = await prisma.contract.findUnique({
      where: { id },
      include: {
        client: true,
        schedule: { orderBy: { installmentNumber: "asc" } },
        payments: { orderBy: { paidAt: "asc" } },
      },
    });
    if (!contract) throw new NotFoundException("Contract not found");
    return toPlain(contract);
  }

  /** Port of demoStore.createContract: unit -> installment, schedule, down payment into the cash account, audit. */
  async create(body: CreateContractDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const unit = await tx.unit.findUnique({ where: { id: body.unitId } });
      const client = await tx.client.findUnique({ where: { id: body.clientId } });
      if (!unit) throw new NotFoundException("Unit not found");
      if (!client) throw new NotFoundException("Client not found");
      const tenantId = client.tenantId;
      const id = `ct-new-${unit.id}`;
      if (await tx.contract.findUnique({ where: { id }, select: { id: true } })) {
        throw new ConflictException("Contract for this unit already exists");
      }
      const claimed = await tx.unit.updateMany({
        where: { id: unit.id, status: { in: ["available", "reserved"] } },
        data: { status: "installment" },
      });
      if (claimed.count === 0) throw new ConflictException("Unit is not free");

      const currency = unit.currency as Currency;
      const total = mul2(Number(unit.areaSqm), Number(unit.pricePerSqm));
      if (body.downPayment > total) throw new BadRequestException("Down payment exceeds the contract total");
      const rate = await latestRate(tx, tenantId);
      const count = await tx.contract.count({ where: { tenantId } });
      const number = `ВД-2026-${String(count + 1).padStart(3, "0")}`;

      const contract = await tx.contract.create({
        data: {
          id,
          tenantId,
          number,
          unitId: unit.id,
          clientId: client.id,
          managerId: body.managerId,
          signedDate: stamp().slice(0, 10),
          currency,
          exchangeRate: rate,
          totalAmount: total,
          downPayment: body.downPayment,
          status: "active",
        },
      });
      const rows = buildEqualSchedule(round2(sub2(total, body.downPayment)), body.installmentCount, body.firstDue);
      if (rows.length > 0) {
        await tx.paymentScheduleItem.createMany({
          data: rows.map((row) => ({
            id: `sch-${id}-${row.installmentNumber}`,
            contractId: id,
            installmentNumber: row.installmentNumber,
            dueDate: row.dueDate,
            plannedAmount: row.plannedAmount,
            paidAmount: 0,
          })),
        });
      }
      if (body.downPayment > 0) {
        const eq = equivalents(body.downPayment, currency, rate);
        await tx.clientPayment.create({
          data: {
            id: `pay-${id}-down`,
            tenantId,
            contractId: id,
            unitId: unit.id,
            clientId: client.id,
            paidAt: stamp().slice(0, 10),
            paymentType: "down",
            currency,
            amount: body.downPayment,
            exchangeRate: rate,
            amountUsd: eq.usd,
            amountTjs: eq.tjs,
            purpose: "Первоначальный взнос",
            status: "posted",
          },
        });
        const account = await tx.account.findFirst({ where: { tenantId, currency, type: "cash" }, orderBy: { id: "asc" } });
        if (account) await tx.account.update({ where: { id: account.id }, data: { balance: { increment: body.downPayment } } });
      }
      await reallocateContract(tx, id);
      await writeAudit(tx, tenantId, actor, "create_contract", "contract", id, number);
      await notify(tx, tenantId, {
        author: actor,
        title: "Создан договор",
        body: `${number}: ${client.fullName}`,
        href: "/app/contracts",
        audience: [...forRoles("director", "sales_head"), ...(await userOfEmployee(tx, body.managerId))],
      });
      return contract;
    });
    return toPlain(result);
  }
}
