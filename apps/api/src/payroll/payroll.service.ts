import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma, type Account, type PayrollItem } from "@wedom/db";
import {
  formatMoney,
  payrollAdjustProblem,
  payrollChanged,
  payrollChangeNote,
  payrollNet,
  payrollOrderLink,
  payrollPeriodProblem,
  periodLabel,
  round2,
  sum2,
} from "@wedom/shared";
import { todayIso, tomorrowIso } from "../common/clock";
import { newId } from "../common/ids";
import { lockNumberSeries, nextCashNumber, rateOnDate, writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedAccount, ownedPayrollRow, type Db } from "../common/tenant-scope";
import type { AccruePayrollDto, AdjustPayrollDto, PayPayrollDto, PayPayrollPeriodDto } from "./payroll.dto";

const figuresOf = (row: PayrollItem) => ({
  baseSalary: Number(row.baseSalary),
  bonus: Number(row.bonus),
  advance: Number(row.advance),
  deduction: Number(row.deduction),
});
const netOf = (row: PayrollItem) => payrollNet(figuresOf(row));

/**
 * Locks the row before reading it. A payout pays the figures it read: without the lock an edit committed between the
 * read and the claim left the order with the old sum and the row with the new one.
 */
async function lockedRow(db: Db, tenantId: string, id: string): Promise<PayrollItem> {
  await db.$queryRaw`SELECT id FROM "PayrollItem" WHERE id = ${id} AND "tenantId" = ${tenantId} FOR UPDATE`;
  return ownedPayrollRow(db, tenantId, id);
}

async function nameOf(db: Db, tenantId: string, employeeId: string): Promise<string | null> {
  const employee = await db.employee.findFirst({ where: { id: employeeId, tenantId }, select: { fullName: true } });
  return employee?.fullName ?? null;
}

/** The TJS bank account a salary leaves: the chosen one, or the first one when the caller did not choose. */
async function payoutAccount(db: Db, tenantId: string, accountId?: string): Promise<Account> {
  const account = accountId
    ? await ownedAccount(db, tenantId, accountId)
    : await db.account.findFirst({ where: { tenantId, currency: "TJS", type: "bank" }, orderBy: [{ name: "asc" }, { id: "asc" }] });
  if (!account) throw new BadRequestException("Нет банковского счёта в TJS для выплаты");
  if (account.currency !== "TJS") throw new BadRequestException(`Счёт «${account.name}» в ${account.currency}, выплата в TJS`);
  if (account.type !== "bank") throw new BadRequestException(`Счёт «${account.name}» не банковский: выплата идёт с расчётного счёта`);
  return account;
}

interface Payout {
  account: Account;
  categoryId: string | null;
  rate: number;
  date: string;
  actor: string;
}

async function payoutContext(db: Db, tenantId: string, account: Account, actor: string): Promise<Payout> {
  const category = await db.cashCategory.findFirst({ where: { tenantId, kind: "expense", name: "Зарплата" }, select: { id: true } });
  const date = todayIso();
  return { account, categoryId: category?.id ?? null, rate: await rateOnDate(db, tenantId, date), date, actor };
}

/**
 * One row paid out: the row is claimed, the money leaves the account, and a new cash order records it. A new order
 * every time: the order of a liquidated payout stays in the journal under its own number (it used to be overwritten).
 */
async function payOut(db: Db, tenantId: string, row: PayrollItem, name: string, payout: Payout) {
  const net = netOf(row);
  if (net <= 0) throw new BadRequestException("Нечего выплачивать: итог строки нулевой или отрицательный");
  // Claiming the row is the guard against a second payout: a session that lost the race finds paid already set.
  const claimed = await db.payrollItem.updateMany({ where: { id: row.id, tenantId, paid: false }, data: { paid: true } });
  if (claimed.count === 0) throw new ConflictException("Строка уже выплачена");
  const { account } = payout;
  const spent = await db.account.updateMany({
    where: { id: account.id, tenantId, balance: { gte: net } },
    data: { balance: { decrement: net } },
  });
  if (spent.count === 0) {
    const now = await db.account.findUniqueOrThrow({ where: { id: account.id }, select: { balance: true } });
    throw new BadRequestException(
      `Недостаточно средств на счёте «${account.name}»: есть ${formatMoney(Number(now.balance), "TJS")}, к выплате ${formatMoney(net, "TJS")}`,
    );
  }
  const after = await db.account.findUniqueOrThrow({ where: { id: account.id }, select: { balance: true } });
  const number = await nextCashNumber(db, tenantId);
  const cash = await db.cashTransaction.create({
    data: {
      id: newId("cash-payr"),
      tenantId,
      number,
      txDate: payout.date,
      type: "expense",
      accountId: account.id,
      counterAccountId: null,
      projectId: null,
      categoryId: payout.categoryId,
      contractId: null,
      counterpartyId: null,
      currency: "TJS",
      amount: net,
      exchangeRate: payout.rate,
      amountUsd: round2(net / payout.rate),
      amountTjs: net,
      balanceAfter: after.balance,
      purpose: `Зарплата ${name} за ${periodLabel(row.period)}`,
      status: "posted",
      liquidationReason: null,
      liquidatedBy: null,
      paymentId: payrollOrderLink(row.id),
    },
  });
  await writeAudit(
    db,
    tenantId,
    payout.actor,
    "pay_payroll",
    "payroll",
    row.id,
    `${name} · ${periodLabel(row.period)}: ${formatMoney(net, "TJS")} со счёта «${account.name}», ${number}`,
  );
  return cash;
}

@Injectable()
export class PayrollService {
  /**
   * Rows carry the employee's name and current salary: an accountant has the payroll but not the staff list, and
   * without them every row read «—».
   */
  async list(tenantId: string): Promise<unknown> {
    const [rows, employees] = await Promise.all([
      prisma.payrollItem.findMany({ where: { tenantId }, orderBy: [{ period: "desc" }, { employeeId: "asc" }] }),
      prisma.employee.findMany({ where: { tenantId }, select: { id: true, fullName: true, salaryTjs: true } }),
    ]);
    const byId = new Map(employees.map((employee) => [employee.id, employee]));
    return toPlain(
      rows.map((row) => ({
        ...row,
        employeeName: byId.get(row.employeeId)?.fullName ?? null,
        employeeSalaryTjs: byId.get(row.employeeId)?.salaryTjs ?? null,
      })),
    );
  }

  /** What «Начислить» would do for a month, said before it is done: who gets a row, who already has one, who has no salary. */
  async accrualPreview(tenantId: string, period: string): Promise<unknown> {
    const problem = payrollPeriodProblem(period ?? "", tomorrowIso());
    if (problem) throw new BadRequestException(problem);
    const [employees, existing] = await Promise.all([
      prisma.employee.findMany({ where: { tenantId, status: "active" }, select: { id: true, fullName: true, salaryTjs: true } }),
      prisma.payrollItem.findMany({ where: { tenantId, period }, select: { employeeId: true } }),
    ]);
    const seen = new Set(existing.map((row) => row.employeeId));
    const byName = (a: { fullName: string }, b: { fullName: string }) => a.fullName.localeCompare(b.fullName, "ru");
    const fresh = employees.filter((employee) => Number(employee.salaryTjs) > 0 && !seen.has(employee.id)).sort(byName);
    return toPlain({
      period,
      fresh: fresh.map((employee) => ({ employeeId: employee.id, fullName: employee.fullName, salaryTjs: employee.salaryTjs })),
      total: sum2(fresh.map((employee) => Number(employee.salaryTjs))),
      existing: existing.length,
      withoutSalary: employees.filter((employee) => !(Number(employee.salaryTjs) > 0)).sort(byName).map((employee) => employee.fullName),
    });
  }

  /** Creates the period's rows for active salaried employees; an existing row is never duplicated. */
  async accrue(tenantId: string, body: AccruePayrollDto, actor: string): Promise<unknown> {
    // The server may run behind Dushanbe: tomorrow's date keeps the first hours of a new month open.
    const problem = payrollPeriodProblem(body.period, tomorrowIso());
    if (problem) throw new BadRequestException(problem);
    return prisma.$transaction(async (tx) => {
      // Two accruals of one month at once both saw no rows, and the second failed on the key with a server error.
      await lockNumberSeries(tx, `payroll:${tenantId}:${body.period}`);
      const employees = await tx.employee.findMany({
        where: { tenantId, status: "active", salaryTjs: { gt: 0 } },
        orderBy: { id: "asc" },
        select: { id: true, salaryTjs: true },
      });
      if (employees.length === 0) throw new BadRequestException("Нет активных сотрудников с окладом");
      const existing = await tx.payrollItem.findMany({ where: { tenantId, period: body.period }, select: { employeeId: true } });
      const seen = new Set(existing.map((row) => row.employeeId));
      const fresh = employees.filter((employee) => !seen.has(employee.id));
      let created = 0;
      if (fresh.length > 0) {
        const result = await tx.payrollItem.createMany({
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
          skipDuplicates: true,
        });
        created = result.count;
      }
      if (created > 0) {
        const total = sum2(fresh.map((employee) => Number(employee.salaryTjs)));
        await writeAudit(tx, tenantId, actor, "accrue_payroll", "payroll", body.period, `${periodLabel(body.period)}: строк ${created}, оклады ${formatMoney(total, "TJS")}`);
      }
      return { created, skipped: employees.length - created };
    });
  }

  /** Bonus, advance and deduction are entered before payout; a paid row is immutable. */
  async adjust(tenantId: string, id: string, body: AdjustPayrollDto, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const row = await lockedRow(tx, tenantId, id);
      if (row.paid) throw new ConflictException("Строка уже выплачена — изменения недоступны");
      const before = figuresOf(row);
      const after = {
        ...before,
        bonus: body.bonus ?? before.bonus,
        advance: body.advance ?? before.advance,
        deduction: body.deduction ?? before.deduction,
      };
      // A row cannot owe the company money: advances and deductions stop at what was accrued for the period.
      const problem = payrollAdjustProblem(after);
      if (problem) throw new BadRequestException(problem);
      if (!payrollChanged(before, after)) return toPlain(row);
      const updated = await tx.payrollItem.update({
        where: { id },
        data: { bonus: after.bonus, advance: after.advance, deduction: after.deduction },
      });
      const who = (await nameOf(tx, tenantId, row.employeeId)) ?? "Сотрудник";
      await writeAudit(tx, tenantId, actor, "adjust_payroll", "payroll", id, payrollChangeNote(who, row.period, before, after));
      return toPlain(updated);
    });
  }

  /** An unpaid row can be removed; a paid one is history and is cancelled through its cash order first. */
  async remove(tenantId: string, id: string, actor: string): Promise<unknown> {
    await prisma.$transaction(async (tx) => {
      const row = await lockedRow(tx, tenantId, id);
      if (row.paid) {
        throw new ConflictException("Строка выплачена: сначала ликвидируйте кассовый ордер зарплаты");
      }
      await tx.payrollItem.delete({ where: { id } });
      const who = (await nameOf(tx, tenantId, row.employeeId)) ?? "Сотрудник";
      await writeAudit(tx, tenantId, actor, "delete_payroll", "payroll", id, `${who} · ${periodLabel(row.period)}, к выплате было ${formatMoney(netOf(row), "TJS")}`);
    });
    return { id };
  }

  /** Port of demoStore.payPayroll: net salary leaves the chosen TJS bank account as a salary expense. */
  async pay(tenantId: string, id: string, body: PayPayrollDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const row = await lockedRow(tx, tenantId, id);
      if (row.paid) throw new ConflictException("Строка уже выплачена");
      const name = await nameOf(tx, tenantId, row.employeeId);
      if (!name) throw new NotFoundException("Сотрудник не найден");
      const account = await payoutAccount(tx, tenantId, body?.accountId);
      const cash = await payOut(tx, tenantId, row, name, await payoutContext(tx, tenantId, account, actor));
      return { payroll: await tx.payrollItem.findUniqueOrThrow({ where: { id } }), cash };
    });
    return toPlain(result);
  }

  /**
   * The whole month from one account: every unpaid row that has something to pay, or none of them. Rows that net to
   * zero are left as they are and counted; each paid row gets its own cash order, numbered in the order of names.
   */
  async payPeriod(tenantId: string, body: PayPayrollPeriodDto, actor: string): Promise<unknown> {
    const label = periodLabel(body.period);
    const result = await prisma.$transaction(
      async (tx) => {
        // Rows are locked in one order, so two payouts of the month, or a payout and a single row, queue up instead of
        // paying a row twice; a row that a parallel payout already claimed drops out of the lock with paid set.
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "PayrollItem" WHERE "tenantId" = ${tenantId} AND period = ${body.period} AND paid = false ORDER BY id FOR UPDATE`;
        const rows = locked.length
          ? await tx.payrollItem.findMany({ where: { tenantId, id: { in: locked.map((row) => row.id) }, paid: false } })
          : [];
        const payable = rows.filter((row) => netOf(row) > 0);
        if (payable.length === 0) {
          throw new BadRequestException(
            rows.length ? `За ${label} нечего выплачивать: у невыплаченных строк итог нулевой` : `За ${label} невыплаченных строк нет`,
          );
        }
        const account = await payoutAccount(tx, tenantId, body.accountId);
        const total = sum2(payable.map(netOf));
        if (Number(account.balance) < total - 0.001) {
          throw new BadRequestException(
            `На счёте «${account.name}» ${formatMoney(Number(account.balance), "TJS")}, а к выплате за ${label} ${formatMoney(total, "TJS")}`,
          );
        }
        const employees = await tx.employee.findMany({
          where: { tenantId, id: { in: payable.map((row) => row.employeeId) } },
          select: { id: true, fullName: true },
        });
        const names = new Map(employees.map((employee) => [employee.id, employee.fullName]));
        const missing = payable.find((row) => !names.has(row.employeeId));
        if (missing) throw new NotFoundException("Сотрудник не найден");
        payable.sort((a, b) => (names.get(a.employeeId) ?? "").localeCompare(names.get(b.employeeId) ?? "", "ru") || a.id.localeCompare(b.id));
        const payout = await payoutContext(tx, tenantId, account, actor);
        const cash: Awaited<ReturnType<typeof payOut>>[] = [];
        for (const row of payable) cash.push(await payOut(tx, tenantId, row, names.get(row.employeeId) ?? "", payout));
        return { period: body.period, paid: cash.length, skipped: rows.length - payable.length, total, cash };
      },
      // A month of a large company is dozens of orders in one transaction: the default five seconds is too short.
      { timeout: 60_000, maxWait: 10_000 },
    );
    return toPlain(result);
  }
}
