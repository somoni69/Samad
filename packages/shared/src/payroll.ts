// Payroll rules shared by the API, the demo store and the screen: which month may be accrued, what a row may subtract,
// how a payout's cash order points back at its row, and how an edit reads in the journal.
import { periodLabel } from "./dates";
import { formatMoney, round2, sum2 } from "./money";
import { payrollNet } from "./selectors";

export interface PayrollFigures {
  baseSalary: number;
  bonus: number;
  advance: number;
  deduction: number;
}

/**
 * The cash order of a payout carries its row in `paymentId`, as a housing payment carries its charge. Every payout
 * gets an order of its own: a liquidated one stays in the journal under its number. Orders paid before 2026-11-28
 * had no link and an id `cash-payr-<row id>`, which is still read.
 */
export const PAYROLL_ORDER_LINK = "payroll:";

export function payrollOrderLink(rowId: string): string {
  return `${PAYROLL_ORDER_LINK}${rowId}`;
}

export function payrollRowOfOrder(order: { id: string; paymentId: string | null }): string | null {
  if (order.paymentId?.startsWith(PAYROLL_ORDER_LINK)) return order.paymentId.slice(PAYROLL_ORDER_LINK.length) || null;
  if (!order.paymentId && order.id.startsWith("cash-payr-")) return order.id.slice("cash-payr-".length) || null;
  return null;
}

/** A payroll is accrued for a real month that has already begun: «2062-11» is a typo, not a plan. */
export function payrollPeriodProblem(period: string, today: string): string | null {
  const text = period.trim();
  if (!/^\d{4}-\d{2}$/.test(text)) return "Укажите месяц";
  const month = Number(text.slice(5, 7));
  if (month < 1 || month > 12) return "Такого месяца нет";
  if (text > today.slice(0, 7)) return `Месяц ${periodLabel(text)} ещё не начался: зарплату начисляют за текущий или прошедший месяц`;
  return null;
}

/** A row cannot leave the employee owing the company: advance and deduction stop at what was accrued. */
export function payrollAdjustProblem(row: PayrollFigures): string | null {
  const accrued = round2(row.baseSalary + row.bonus);
  const subtracted = round2(row.advance + row.deduction);
  if (subtracted > accrued + 0.001) {
    return `Аванс и удержание больше начисленного: начислено ${formatMoney(accrued, "TJS")}, вычитаете ${formatMoney(subtracted, "TJS")}`;
  }
  return null;
}

const EDITABLE: readonly (readonly ["bonus" | "advance" | "deduction", string])[] = [
  ["bonus", "премия"],
  ["advance", "аванс"],
  ["deduction", "удержание"],
];

/** Journal text of an edit: who and which month, what changed, what the row now pays. */
export function payrollChangeNote(who: string, period: string, before: PayrollFigures, after: PayrollFigures): string {
  const head = `${who} · ${periodLabel(period)}`;
  const parts = EDITABLE.filter(([key]) => round2(before[key]) !== round2(after[key])).map(
    ([key, label]) => `${label} ${formatMoney(before[key])} → ${formatMoney(after[key])}`,
  );
  if (parts.length === 0) return `${head}: без изменений`;
  return `${head}: ${parts.join(", ")}; к выплате ${formatMoney(payrollNet(after), "TJS")}`;
}

export function payrollChanged(before: PayrollFigures, after: PayrollFigures): boolean {
  return EDITABLE.some(([key]) => round2(before[key]) !== round2(after[key]));
}

/** A payout of the whole month: the unpaid rows that have something to pay, the ones that net to zero, the sum. */
export function payrollPayable<T extends PayrollFigures & { period: string; paid: boolean }>(
  rows: readonly T[],
  period: string,
): { payable: T[]; empty: T[]; total: number } {
  const open = rows.filter((row) => row.period === period && !row.paid);
  const payable = open.filter((row) => payrollNet(row) > 0);
  return {
    payable,
    empty: open.filter((row) => payrollNet(row) <= 0),
    total: sum2(payable.map((row) => payrollNet(row))),
  };
}
