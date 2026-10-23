import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { formatMoney, payrollNet, round2 } from "@wedom/shared";
import { todayIso } from "../common/clock";
import { nextCashNumber, rateOnDate, stamp, writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedAccount, ownedPayrollRow } from "../common/tenant-scope";
import type { AccruePayrollDto, AdjustPayrollDto, PayPayrollDto } from "./payroll.dto";

@Injectable()
export class PayrollService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.payrollItem.findMany({
      where: { tenantId },
      orderBy: [{ period: "desc" }, { employeeId: "asc" }],
    });
    return toPlain(rows);
  }

  /** Creates the period's rows for active salaried employees; an existing row is never duplicated. */
  async accrue(tenantId: string, body: AccruePayrollDto, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const employees = await tx.employee.findMany({
        where: { tenantId, status: "active", salaryTjs: { gt: 0 } },
        orderBy: { id: "asc" },
        select: { id: true, salaryTjs: true },
      });
      if (employees.length === 0) throw new BadRequestException("Нет активных сотрудников с окладом");
      const existing = await tx.payrollItem.findMany({ where: { tenantId, period: body.period }, select: { employeeId: true } });
      const seen = new Set(existing.map((row) => row.employeeId));
      const fresh = employees.filter((employee) => !seen.has(employee.id));
      if (fresh.length > 0) {
        await tx.payrollItem.createMany({
          data: fresh.map((employee) => ({
            id: `payr-${employee.id}-${body.period}`,
            tenantId,
            employeeId: employee.id,
            period: body.period,
            baseSalary: employee.salaryTjs,
            bonus: 0,
            advance: 0,
            deduction: 0,
            paid: false,
          })),
        });
      }
      await writeAudit(tx, tenantId, actor, "accrue_payroll", "payroll", body.period, String(fresh.length));
      return { created: fresh.length, skipped: employees.length - fresh.length };
    });
  }

  /** Bonus, advance and deduction are entered before payout; a paid row is immutable. */
  async adjust(tenantId: string, id: string, body: AdjustPayrollDto, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const row = await ownedPayrollRow(tx, tenantId, id);
      if (row.paid) throw new ConflictException("Строка уже выплачена — изменения недоступны");
      const next = {
        bonus: body.bonus ?? Number(row.bonus),
        advance: body.advance ?? Number(row.advance),
        deduction: body.deduction ?? Number(row.deduction),
      };
      // A row cannot owe the company money: advances and deductions stop at what was accrued for the period.
      const accrued = round2(Number(row.baseSalary) + next.bonus);
      const subtracted = round2(next.advance + next.deduction);
      if (subtracted > accrued + 0.001) {
        throw new BadRequestException(
          `Аванс и удержание больше начисленного: есть ${formatMoney(accrued, "TJS")}, вычитаете ${formatMoney(subtracted, "TJS")}`,
        );
      }
      const updated = await tx.payrollItem.update({ where: { id }, data: next });
      await writeAudit(tx, tenantId, actor, "adjust_payroll", "payroll", id, JSON.stringify(next));
      return toPlain(updated);
    });
  }

  /** An unpaid row can be removed; a paid one is history and is cancelled through its cash order first. */
  async remove(tenantId: string, id: string, actor: string): Promise<unknown> {
    await prisma.$transaction(async (tx) => {
      const row = await ownedPayrollRow(tx, tenantId, id);
      if (row.paid) {
        throw new ConflictException("Строка выплачена: сначала ликвидируйте кассовый ордер зарплаты");
      }
      await tx.payrollItem.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_payroll", "payroll", id, row.period);
    });
    return { id };
  }

  /** Port of demoStore.payPayroll: net salary leaves the chosen TJS bank account as a salary expense. */
  async pay(tenantId: string, id: string, body: PayPayrollDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const row = await ownedPayrollRow(tx, tenantId, id);
      if (row.paid) throw new ConflictException("Строка уже выплачена");
      const employee = await tx.employee.findFirst({ where: { id: row.employeeId, tenantId }, select: { fullName: true } });
      if (!employee) throw new NotFoundException("Сотрудник не найден");

      const net = payrollNet({
        baseSalary: Number(row.baseSalary),
        bonus: Number(row.bonus),
        advance: Number(row.advance),
        deduction: Number(row.deduction),
      });
      if (net <= 0) throw new BadRequestException("Нечего выплачивать: итог строки нулевой или отрицательный");

      // The payout goes through the chosen TJS bank account; without a choice the first one is used.
      const requestedAccountId = body?.accountId;
      const account = requestedAccountId
        ? await ownedAccount(tx, tenantId, requestedAccountId)
        : await tx.account.findFirst({
            where: { tenantId, currency: "TJS", type: "bank" },
            orderBy: [{ name: "asc" }, { id: "asc" }],
          });
      if (!account) throw new BadRequestException("Нет банковского счёта в TJS для выплаты");
      if (requestedAccountId && account.currency !== "TJS") {
        throw new BadRequestException(`Счёт «${account.name}» в ${account.currency}, выплата в TJS`);
      }
      if (requestedAccountId && account.type !== "bank") {
        throw new BadRequestException(`Счёт «${account.name}» не банковский: выплата идёт с расчётного счёта`);
      }
      const salaryCategory = await tx.cashCategory.findFirst({
        where: { tenantId, kind: "expense", name: "Зарплата" },
        select: { id: true },
      });
      const balance = Number(account.balance);
      if (balance < net - 0.001) throw new BadRequestException(`Недостаточно средств на счёте: есть ${formatMoney(balance, "TJS")}`);

      // Claiming the row is the lock: a second session that races this payout finds paid already set and gets 409.
      const claimed = await tx.payrollItem.updateMany({ where: { id, paid: false }, data: { paid: true } });
      if (claimed.count === 0) throw new ConflictException("Строка уже выплачена");
      const spent = await tx.account.updateMany({
        where: { id: account.id, tenantId, balance: { gte: net } },
        data: { balance: { decrement: net } },
      });
      if (spent.count === 0) {
        throw new BadRequestException(`Недостаточно средств на счёте: есть ${formatMoney(balance, "TJS")}`);
      }
      const after = await tx.account.findUniqueOrThrow({ where: { id: account.id }, select: { balance: true } });
      const rate = await rateOnDate(tx, tenantId, todayIso());

      // Upsert: liquidating the order makes the row payable again, so the same id is reused for the second payout.
      const cashId = `cash-payr-${row.id}`;
      const order = {
        tenantId,
        number: await nextCashNumber(tx, tenantId),
        txDate: stamp().slice(0, 10),
        type: "expense",
        accountId: account.id,
        counterAccountId: null,
        projectId: null,
        categoryId: salaryCategory?.id ?? null,
        contractId: null,
        counterpartyId: null,
        currency: "TJS",
        amount: net,
        exchangeRate: rate,
        amountUsd: round2(net / rate),
        amountTjs: net,
        balanceAfter: after.balance,
        purpose: `Зарплата ${employee.fullName} за ${row.period}`,
        status: "posted",
        liquidationReason: null,
        liquidatedBy: null,
        paymentId: null,
      };
      const cash = await tx.cashTransaction.upsert({ where: { id: cashId }, create: { id: cashId, ...order }, update: order });
      await writeAudit(tx, tenantId, actor, "pay_payroll", "payroll", id, String(net));
      return { payroll: await tx.payrollItem.findUniqueOrThrow({ where: { id } }), cash };
    });
    return toPlain(result);
  }
}
