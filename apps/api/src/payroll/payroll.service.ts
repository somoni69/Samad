import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { payrollNet, round2 } from "@wedom/shared";
import { todayIso } from "../common/clock";
import { rateOnDate, stamp, writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedPayrollRow } from "../common/tenant-scope";

/** Salary is paid from the TJS bank account, as in the seeded chart of accounts. */
const BANK_ACCOUNT_ID = "acc-bank-tjs";

@Injectable()
export class PayrollService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.payrollItem.findMany({
      where: { tenantId },
      orderBy: [{ period: "desc" }, { employeeId: "asc" }],
    });
    return toPlain(rows);
  }

  /** Port of demoStore.payPayroll: net salary leaves the TJS bank account as a salary expense. */
  async pay(tenantId: string, id: string, actor: string): Promise<unknown> {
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

      const account = await tx.account.findFirst({ where: { id: BANK_ACCOUNT_ID, tenantId } });
      if (!account) throw new BadRequestException("Нет банковского счёта в TJS для выплаты");
      const balance = Number(account.balance);
      if (balance < net - 0.001) throw new BadRequestException(`Недостаточно средств на счёте: есть ${balance.toFixed(2)} TJS`);

      await tx.payrollItem.update({ where: { id }, data: { paid: true } });
      await tx.account.update({ where: { id: account.id }, data: { balance: { decrement: net } } });
      const after = await tx.account.findUniqueOrThrow({ where: { id: account.id }, select: { balance: true } });
      const rate = await rateOnDate(tx, tenantId, todayIso());

      // Upsert: liquidating the order makes the row payable again, so the same id is reused for the second payout.
      const cashId = `cash-payr-${row.id}`;
      const order = {
        tenantId,
        number: `КО-ЗП-${row.employeeId}`,
        txDate: stamp().slice(0, 10),
        type: "expense",
        accountId: BANK_ACCOUNT_ID,
        counterAccountId: null,
        projectId: null,
        categoryId: "cat-salary",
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
