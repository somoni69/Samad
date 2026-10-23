import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { buildEqualSchedule, equivalents, mul2, round2, sub2, type Currency } from "@wedom/shared";
import { todayIso } from "../common/clock";
import { forRoles, notify, userOfEmployee } from "../common/notify";
import { lockNumberSeries, postPaymentOrder, rateOnDate, reallocateContract, stamp, writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedAccount, ownedClient, ownedContract, ownedEmployee, ownedUnit } from "../common/tenant-scope";
import type { CreateContractDto } from "./create-contract.dto";

@Injectable()
export class ContractsService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.contract.findMany({
      where: { tenantId },
      orderBy: [{ signedDate: "desc" }, { number: "asc" }],
      include: {
        client: { select: { id: true, fullName: true, phone: true } },
      },
    });
    return toPlain(rows);
  }

  async get(tenantId: string, id: string): Promise<unknown> {
    const contract = await prisma.contract.findFirst({
      where: { id, tenantId },
      include: {
        client: true,
        schedule: { orderBy: { installmentNumber: "asc" } },
        payments: { orderBy: { paidAt: "asc" } },
      },
    });
    if (!contract) throw new NotFoundException("Договор не найден");
    return toPlain(contract);
  }

  /** Port of demoStore.createContract: unit -> installment/sold, schedule, down payment with its cash order, audit. */
  async create(tenantId: string, body: CreateContractDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const unit = await ownedUnit(tx, tenantId, body.unitId);
      const client = await ownedClient(tx, tenantId, body.clientId);
      await ownedEmployee(tx, tenantId, body.managerId);

      // A terminated contract stays in the ledger but must not own the premises forever, so the next contract on
      // the same unit gets its own id; the atomic unit claim below is what still blocks a double sale.
      const base = `ct-new-${unit.id}`;
      const taken = new Set((await tx.contract.findMany({ where: { unitId: unit.id }, select: { id: true } })).map((row) => row.id));
      let id = base;
      for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;

      const currency = unit.currency as Currency;
      const total = mul2(Number(unit.areaSqm), Number(unit.pricePerSqm));
      if (body.downPayment > total) throw new BadRequestException("Взнос не может быть больше суммы договора");
      const settled = body.downPayment >= total - 0.001;

      // One atomic claim: a unit that is already sold or in another contract cannot be taken twice.
      const claimed = await tx.unit.updateMany({
        where: { id: unit.id, status: { in: ["available", "reserved"] } },
        data: { status: settled ? "sold" : "installment" },
      });
      if (claimed.count === 0) throw new ConflictException("Помещение уже продано или оформляется");

      const rate = await rateOnDate(tx, tenantId, todayIso());
      const signedDate = stamp().slice(0, 10);
      if (!settled && body.installmentCount < 1) {
        throw new BadRequestException("Для рассрочки нужен хотя бы один платёж");
      }
      const prefix = `ВД-${signedDate.slice(0, 4)}-`;
      await lockNumberSeries(tx, `contract:${tenantId}:${prefix}`);
      const used = new Set(
        (await tx.contract.findMany({ where: { tenantId, number: { startsWith: prefix } }, select: { number: true } })).map((row) => row.number),
      );
      let seq = used.size + 1;
      while (used.has(`${prefix}${String(seq).padStart(3, "0")}`)) seq += 1;
      const number = `${prefix}${String(seq).padStart(3, "0")}`;

      const contract = await tx.contract.create({
        data: {
          id,
          tenantId,
          number,
          unitId: unit.id,
          clientId: client.id,
          managerId: body.managerId,
          signedDate,
          currency,
          exchangeRate: rate,
          totalAmount: total,
          downPayment: body.downPayment,
          status: settled ? "completed" : "active",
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
        let downAccountId: string | undefined;
        if (body.accountId) {
          const account = await ownedAccount(tx, tenantId, body.accountId);
          if (account.currency !== currency) {
            throw new BadRequestException(`Счёт «${account.name}» в ${account.currency}, договор в ${currency}`);
          }
          downAccountId = account.id;
        }
        const eq = equivalents(body.downPayment, currency, rate);
        const paymentId = `pay-${id}-down`;
        await tx.clientPayment.create({
          data: {
            id: paymentId,
            tenantId,
            contractId: id,
            unitId: unit.id,
            clientId: client.id,
            paidAt: signedDate,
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
        await postPaymentOrder(tx, tenantId, {
          paymentId,
          paidAt: signedDate,
          currency,
          amount: body.downPayment,
          exchangeRate: rate,
          amountUsd: eq.usd,
          amountTjs: eq.tjs,
          contractId: id,
          contractNumber: number,
          projectId: unit.projectId,
          accountId: downAccountId,
        });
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

  /**
   * Cancels an active contract: the unit returns to sale, while posted payments and their cash orders stay in
   * the ledger as history. A completed contract cannot be cancelled because it has nothing left to unwind.
   */
  async terminate(tenantId: string, id: string, reason: string, actor: string): Promise<unknown> {
    const text = reason.trim();
    if (!text) throw new BadRequestException("Нужна причина расторжения");
    const result = await prisma.$transaction(async (tx) => {
      const contract = await ownedContract(tx, tenantId, id);
      if (contract.status === "terminated") throw new ConflictException("Договор уже расторгнут");
      if (contract.status === "completed") throw new ConflictException("Договор полностью оплачен: расторжение невозможно");
      const claimed = await tx.contract.updateMany({
        where: { id, status: { not: "terminated" } },
        data: { status: "terminated" },
      });
      if (claimed.count === 0) throw new ConflictException("Договор уже расторгнут");
      await tx.unit.updateMany({ where: { id: contract.unitId, status: "installment" }, data: { status: "available" } });
      await writeAudit(tx, tenantId, actor, "terminate_contract", "contract", id, text);
      await notify(tx, tenantId, {
        author: actor,
        title: "Договор расторгнут",
        body: `${contract.number}: ${text}`,
        href: "/app/contracts",
        audience: [...forRoles("director", "sales_head"), ...(await userOfEmployee(tx, contract.managerId))],
      });
      return tx.contract.findUniqueOrThrow({ where: { id } });
    });
    return toPlain(result);
  }
}
