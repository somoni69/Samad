import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { add2, round2, sub2 } from "@wedom/shared";
import { latestRate, stamp, writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";

const BANK_ACCOUNT_ID = "acc-bank-tjs";

@Injectable()
export class PayrollService {
  async list(): Promise<unknown> {
    const rows = await prisma.payrollItem.findMany({ orderBy: [{ period: "desc" }, { employeeId: "asc" }] });
    return toPlain(rows);
  }

  /** Port of demoStore.payPayroll: net salary leaves the TJS bank account as a salary expense. */
  async pay(id: string, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const row = await tx.payrollItem.findUnique({ where: { id } });
      if (!row) throw new NotFoundException("Payroll row not found");
      const claimed = await tx.payrollItem.updateMany({ where: { id, paid: false }, data: { paid: true } });
      if (claimed.count === 0) throw new ConflictException("Payroll row is already paid");

      const net = round2(
        sub2(sub2(add2(Number(row.baseSalary), Number(row.bonus)), Number(row.advance)), Number(row.deduction)),
      );
      const account = await tx.account.findUnique({ where: { id: BANK_ACCOUNT_ID } });
      if (account) await tx.account.update({ where: { id: account.id }, data: { balance: { decrement: net } } });
      const after = account ? await tx.account.findUniqueOrThrow({ where: { id: account.id } }) : null;
      const employee = await tx.employee.findUnique({ where: { id: row.employeeId }, select: { fullName: true } });
      const rate = await latestRate(tx, row.tenantId);
      const cash = await tx.cashTransaction.create({
        data: {
          id: `cash-payr-${row.id}`,
          tenantId: row.tenantId,
          number: `КО-ЗП-${row.employeeId}`,
          txDate: stamp().slice(0, 10),
          type: "expense",
          accountId: BANK_ACCOUNT_ID,
          counterAccountId: null,
          categoryId: "cat-salary",
          currency: "TJS",
          amount: net,
          exchangeRate: rate,
          amountUsd: round2(net / rate),
          amountTjs: net,
          balanceAfter: after ? after.balance : 0,
          purpose: `Зарплата ${employee?.fullName ?? ""} за ${row.period}`,
          status: "posted",
        },
      });
      await writeAudit(tx, row.tenantId, actor, "pay_payroll", "payroll", id, String(net));
      return { payroll: await tx.payrollItem.findUniqueOrThrow({ where: { id } }), cash };
    });
    return toPlain(result);
  }
}
