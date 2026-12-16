import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma, type Prisma } from "@wedom/db";
import { buildEqualSchedule, equivalents, formatMoney, mul2, round2, sub2, type Currency } from "@wedom/shared";
import { isFutureDate, todayIso } from "../common/clock";
import { newId } from "../common/ids";
import { forRoles, notify, userOfEmployee } from "../common/notify";
import { REFUND_PREFIX, lockNumberSeries, nextCashNumber, postPaymentOrder, rateOnDate, reallocateContract, refundableOf, stamp, writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedAccount, ownedClient, ownedContract, ownedEmployee, ownedUnit } from "../common/tenant-scope";
import type { CreateContractDto } from "./create-contract.dto";
import type { RefundContractDto } from "./refund-contract.dto";
import type { ReissueContractDto } from "./reissue-contract.dto";

type Tx = Prisma.TransactionClient;

/** A terminated contract stays in the ledger, so the next one on the same unit gets an id of its own. */
async function freeContractId(tx: Tx, unitId: string): Promise<string> {
  const base = `ct-new-${unitId}`;
  const taken = new Set((await tx.contract.findMany({ where: { unitId }, select: { id: true } })).map((row) => row.id));
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  return id;
}

/** ВД-<год>-NNN, unique per company; the series lock keeps two contracts signed at once from sharing a number. */
async function nextContractNumber(tx: Tx, tenantId: string, signedDate: string): Promise<string> {
  const prefix = `ВД-${signedDate.slice(0, 4)}-`;
  await lockNumberSeries(tx, `contract:${tenantId}:${prefix}`);
  const used = new Set(
    (await tx.contract.findMany({ where: { tenantId, number: { startsWith: prefix } }, select: { number: true } })).map((row) => row.number),
  );
  let seq = used.size + 1;
  while (used.has(`${prefix}${String(seq).padStart(3, "0")}`)) seq += 1;
  return `${prefix}${String(seq).padStart(3, "0")}`;
}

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

  /** Unit -> installment/sold, schedule, down payment with its cash order, audit. */
  async create(tenantId: string, body: CreateContractDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const unit = await ownedUnit(tx, tenantId, body.unitId);
      const client = await ownedClient(tx, tenantId, body.clientId);
      await ownedEmployee(tx, tenantId, body.managerId);

      // A terminated contract stays in the ledger but must not own the premises forever, so the next contract on
      // the same unit gets its own id; the atomic unit claim below is what still blocks a double sale.
      const id = await freeContractId(tx, unit.id);

      const currency = unit.currency as Currency;
      const total = mul2(Number(unit.areaSqm), Number(unit.pricePerSqm));
      if (body.downPayment > total) throw new BadRequestException("Взнос не может быть больше суммы договора");
      const settled = body.downPayment >= total - 0.001;

      // One atomic claim: a unit that is already sold or in another contract cannot be taken twice.
      const claimed = await tx.unit.updateMany({
        where: { id: unit.id, status: { in: ["available", "reserved"] } },
        data: { status: settled ? "sold" : "installment", reservedClientId: null, reservedUntil: null },
      });
      if (claimed.count === 0) throw new ConflictException("Помещение уже продано или оформляется");

      const rate = await rateOnDate(tx, tenantId, todayIso());
      const signedDate = stamp().slice(0, 10);
      if (!settled && body.installmentCount < 1) {
        throw new BadRequestException("Для рассрочки нужен хотя бы один платёж");
      }
      const number = await nextContractNumber(tx, tenantId, signedDate);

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
        href: "/crm/contracts",
        audience: [...forRoles("director", "sales_head"), ...(await userOfEmployee(tx, body.managerId))],
      });
      return contract;
    });
    return toPlain(result);
  }

  /**
   * Переоформление: the buyer gives up the unit of a live contract and takes another one. The old contract closes as
   * terminated with a link to its successor and its unit returns to sale; the new contract is signed on the chosen
   * unit at that unit's price, and every payment of the old one moves over with its cash order. No money moves: it
   * was received once and is now credited to the new premises. Paid down payments stay the new down payment, paid
   * installments become one settled line at the head of the new schedule, and the rest of the price is split anew.
   */
  async reissue(tenantId: string, id: string, body: ReissueContractDto, actor: string): Promise<unknown> {
    const reason = body.reason.trim();
    if (!reason) throw new BadRequestException("Укажите причину переоформления");
    const result = await prisma.$transaction(async (tx) => {
      const old = await ownedContract(tx, tenantId, id);
      if (old.status === "terminated") throw new ConflictException("Договор расторгнут: переоформить его нельзя");
      // Same lock as a payment on this contract: no payment may land on the old contract while its money is moved.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${old.id}))`;
      const unit = await ownedUnit(tx, tenantId, body.unitId);
      if (unit.id === old.unitId) throw new BadRequestException("Выберите другое помещение: это уже в договоре");
      const currency = old.currency as Currency;
      if (unit.currency !== currency) {
        throw new BadRequestException(`Помещение продаётся в ${unit.currency}, договор в ${currency}: переоформление только в той же валюте`);
      }

      const posted = await tx.clientPayment.findMany({ where: { contractId: old.id, status: "posted" }, select: { amount: true, paymentType: true } });
      const paid = round2(posted.reduce((acc, row) => acc + Number(row.amount), 0));
      const paidDown = round2(posted.filter((row) => row.paymentType === "down").reduce((acc, row) => acc + Number(row.amount), 0));
      const paidRest = round2(sub2(paid, paidDown));
      const total = mul2(Number(unit.areaSqm), Number(unit.pricePerSqm));
      if (paid > total + 0.001) {
        throw new BadRequestException(
          `Оплачено ${formatMoney(paid, currency)}, а новое помещение стоит ${formatMoney(total, currency)}: выберите помещение не дешевле оплаченного`,
        );
      }
      const settled = paid >= total - 0.001;
      const remaining = settled ? 0 : round2(sub2(total, paid));
      if (!settled && body.installmentCount < 1) throw new BadRequestException("Для остатка нужен хотя бы один платёж");

      const claimed = await tx.unit.updateMany({
        where: { id: unit.id, status: { in: ["available", "reserved"] } },
        data: { status: settled ? "sold" : "installment", reservedClientId: null, reservedUntil: null },
      });
      if (claimed.count === 0) throw new ConflictException("Помещение уже продано или оформляется");

      const successorId = await freeContractId(tx, unit.id);
      const closed = await tx.contract.updateMany({
        where: { id: old.id, status: { in: ["active", "completed"] } },
        data: { status: "terminated", reissuedToId: successorId },
      });
      if (closed.count === 0) throw new ConflictException("Договор уже расторгнут");
      await tx.unit.updateMany({
        where: { id: old.unitId, block: { project: { tenantId } }, status: { in: ["installment", "sold"] } },
        data: { status: "available" },
      });

      const signedDate = stamp().slice(0, 10);
      const rate = await rateOnDate(tx, tenantId, todayIso());
      const number = await nextContractNumber(tx, tenantId, signedDate);
      const contract = await tx.contract.create({
        data: {
          id: successorId,
          tenantId,
          number,
          unitId: unit.id,
          clientId: old.clientId,
          managerId: old.managerId,
          signedDate,
          currency,
          exchangeRate: rate,
          totalAmount: total,
          downPayment: paidDown,
          status: settled ? "completed" : "active",
          reissuedFromId: old.id,
        },
      });
      // The installments already paid on the old contract are one settled line, so the new schedule starts where the
      // buyer actually is instead of crediting old money against future months.
      const head = paidRest > 0.001 ? [{ dueDate: signedDate, plannedAmount: paidRest }] : [];
      const tail = buildEqualSchedule(remaining, settled ? 0 : body.installmentCount, body.firstDue);
      const rows = [...head, ...tail].map((row, index) => ({ ...row, installmentNumber: index + 1 }));
      if (rows.length > 0) {
        await tx.paymentScheduleItem.createMany({
          data: rows.map((row) => ({
            id: `sch-${successorId}-${row.installmentNumber}`,
            contractId: successorId,
            installmentNumber: row.installmentNumber,
            dueDate: row.dueDate,
            plannedAmount: row.plannedAmount,
            paidAmount: 0,
          })),
        });
      }
      // Payments and their cash orders follow the buyer: the money is now the new unit's, in the new unit's project.
      const moved = await tx.clientPayment.findMany({ where: { contractId: old.id }, select: { id: true } });
      await tx.clientPayment.updateMany({ where: { contractId: old.id }, data: { contractId: successorId, unitId: unit.id } });
      if (moved.length > 0) {
        await tx.cashTransaction.updateMany({
          where: { tenantId, contractId: old.id, paymentId: { in: moved.map((row) => row.id) } },
          data: { contractId: successorId, projectId: unit.projectId },
        });
      }
      await reallocateContract(tx, old.id);
      await reallocateContract(tx, successorId);

      const client = await tx.client.findFirst({ where: { id: old.clientId, tenantId }, select: { fullName: true } });
      const credited = formatMoney(paid, currency);
      await writeAudit(tx, tenantId, actor, "reissue_contract", "contract", old.id, `${old.number} → ${number}, помещение ${unit.unitNumber}, зачтено ${credited}: ${reason}`);
      await writeAudit(tx, tenantId, actor, "create_contract", "contract", successorId, `${number} (переоформление ${old.number})`);
      await notify(tx, tenantId, {
        author: actor,
        title: "Договор переоформлен",
        body: `${old.number} → ${number}: ${client?.fullName ?? ""}, зачтено ${credited}`,
        href: "/crm/contracts",
        audience: [...forRoles("director", "sales_head", "accountant"), ...(await userOfEmployee(tx, old.managerId))],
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
        href: "/crm/contracts",
        audience: [...forRoles("director", "sales_head"), ...(await userOfEmployee(tx, contract.managerId))],
      });
      return tx.contract.findUniqueOrThrow({ where: { id } });
    });
    return toPlain(result);
  }

  /**
   * Возврат покупателю по расторгнутому договору. The refund is a cash expense order bound to the contract
   * (`cash-refund-…`), so the journal, the reports and the storno work as for any order; liquidating that order
   * cancels the refund. Never more than the buyer paid and has not got back, never more than the account holds.
   */
  async refund(tenantId: string, id: string, body: RefundContractDto, actor: string): Promise<unknown> {
    if (!(body.amount > 0)) throw new BadRequestException("Сумма возврата должна быть больше нуля");
    if (isFutureDate(body.date)) throw new BadRequestException("Дата возврата не может быть в будущем");
    const result = await prisma.$transaction(async (tx) => {
      const contract = await ownedContract(tx, tenantId, id);
      if (contract.status !== "terminated") {
        throw new ConflictException("Возврат оформляется только по расторгнутому договору");
      }
      // Same lock as a payment on this contract: two refunds at once must not both fit into the same remainder.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${contract.id}))`;
      const currency = contract.currency as Currency;
      const { left } = await refundableOf(tx, tenantId, contract.id);
      if (left <= 0.001) throw new ConflictException("Покупателю уже возвращено всё, что он оплатил");
      if (body.amount > left + 0.001) {
        throw new BadRequestException(`Сумма больше, чем осталось вернуть: ${formatMoney(left, currency)}`);
      }
      const account = await ownedAccount(tx, tenantId, body.accountId);
      if (account.currency !== currency) {
        throw new BadRequestException(`Счёт «${account.name}» в ${account.currency}, договор в ${currency}`);
      }
      const spent = await tx.account.updateMany({
        where: { id: account.id, tenantId, balance: { gte: body.amount } },
        data: { balance: { decrement: body.amount } },
      });
      if (spent.count === 0) {
        throw new BadRequestException(`Недостаточно средств на счёте «${account.name}»: есть ${formatMoney(Number(account.balance), currency)}`);
      }
      const after = await tx.account.findUniqueOrThrow({ where: { id: account.id }, select: { balance: true } });
      const [client, unit] = await Promise.all([
        tx.client.findFirst({ where: { id: contract.clientId, tenantId }, select: { fullName: true } }),
        tx.unit.findFirst({ where: { id: contract.unitId }, select: { projectId: true } }),
      ]);
      const category =
        (await tx.cashCategory.findFirst({ where: { tenantId, kind: "expense", name: "Возврат покупателям" }, select: { id: true } })) ??
        (await tx.cashCategory.create({ data: { id: newId("cat"), tenantId, kind: "expense", name: "Возврат покупателям", parentId: null }, select: { id: true } }));
      const rate = await rateOnDate(tx, tenantId, body.date);
      const eq = equivalents(body.amount, currency, rate);
      const order = await tx.cashTransaction.create({
        data: {
          id: newId(REFUND_PREFIX.slice(0, -1)),
          tenantId,
          number: await nextCashNumber(tx, tenantId),
          txDate: body.date,
          type: "expense",
          accountId: account.id,
          counterAccountId: null,
          projectId: unit?.projectId ?? null,
          categoryId: category.id,
          contractId: contract.id,
          counterpartyId: null,
          currency,
          amount: body.amount,
          exchangeRate: rate,
          amountUsd: eq.usd,
          amountTjs: eq.tjs,
          balanceAfter: after.balance,
          purpose: body.purpose || `Возврат по договору ${contract.number}${client ? `, ${client.fullName}` : ""}`,
          status: "posted",
        },
      });
      await writeAudit(tx, tenantId, actor, "refund_contract", "contract", contract.id, `${order.number}: ${formatMoney(body.amount, currency)}`);
      await notify(tx, tenantId, {
        author: actor,
        title: "Возврат покупателю",
        body: `${contract.number}: ${formatMoney(body.amount, currency)}`,
        href: "/crm/contracts",
        audience: [...forRoles("director", "accountant"), ...(await userOfEmployee(tx, contract.managerId))],
      });
      return order;
    });
    return toPlain(result);
  }
}
