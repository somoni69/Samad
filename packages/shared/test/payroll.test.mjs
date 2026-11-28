// Payroll rules shared by the API, the demo store and the screen: the month, what a row may subtract, the order link.
import assert from "node:assert/strict";
import { test } from "node:test";
import shared from "../dist/index.js";

const { demoStore, payrollAdjustProblem, payrollChangeNote, payrollChanged, payrollOrderLink, payrollPayable, payrollPeriodProblem, payrollRowOfOrder } = shared;

test("начисляют за текущий или прошедший месяц", () => {
  assert.equal(payrollPeriodProblem("2026-11", "2026-11-28"), null);
  assert.equal(payrollPeriodProblem("2025-12", "2026-11-28"), null);
  assert.match(payrollPeriodProblem("2026-12", "2026-11-28"), /ещё не начался/);
  assert.match(payrollPeriodProblem("2062-11", "2026-11-28"), /ещё не начался/);
  assert.equal(payrollPeriodProblem("2026-13", "2026-11-28"), "Такого месяца нет");
  assert.equal(payrollPeriodProblem("2026-00", "2026-11-28"), "Такого месяца нет");
  assert.equal(payrollPeriodProblem("", "2026-11-28"), "Укажите месяц");
  assert.equal(payrollPeriodProblem("11.2026", "2026-11-28"), "Укажите месяц");
});

test("аванс и удержание не больше начисленного", () => {
  const row = { baseSalary: 5000, bonus: 500, advance: 0, deduction: 0 };
  assert.equal(payrollAdjustProblem({ ...row, advance: 5000, deduction: 500 }), null);
  assert.match(payrollAdjustProblem({ ...row, advance: 5000, deduction: 500.01 }), /больше начисленного/);
});

test("журнал правки: что изменилось и сколько к выплате", () => {
  const before = { baseSalary: 5000, bonus: 0, advance: 2000, deduction: 0 };
  const after = { ...before, bonus: 500, advance: 0 };
  const note = payrollChangeNote("Иванов Иван", "2026-11", before, after);
  assert.equal(note.replace(/ /g, " "), "Иванов Иван · ноя 2026: премия 0,00 → 500,00, аванс 2 000,00 → 0,00; к выплате 5 500,00 с.");
  assert.equal(payrollChangeNote("Иванов Иван", "2026-11", before, before), "Иванов Иван · ноя 2026: без изменений");
  assert.equal(payrollChanged(before, { ...before, deduction: 0.001 }), false);
  assert.equal(payrollChanged(before, after), true);
});

test("ордер выплаты находит свою строку, и старый, и новый", () => {
  assert.equal(payrollRowOfOrder({ id: "cash-payr-8f1c", paymentId: payrollOrderLink("payr-emp-1-2026-11") }), "payr-emp-1-2026-11");
  assert.equal(payrollRowOfOrder({ id: "cash-payr-payr-emp-1-2026-10", paymentId: null }), "payr-emp-1-2026-10");
  assert.equal(payrollRowOfOrder({ id: "cash-house-1", paymentId: "housing:h-1" }), null);
  assert.equal(payrollRowOfOrder({ id: "cash-pay-1", paymentId: "pay-1" }), null);
});

test("выплата за месяц: невыплаченные строки с суммой, нулевые отдельно", () => {
  const rows = [
    { id: "a", period: "2026-11", paid: false, baseSalary: 5000, bonus: 0, advance: 0, deduction: 0 },
    { id: "b", period: "2026-11", paid: false, baseSalary: 3000, bonus: 0, advance: 3000, deduction: 0 },
    { id: "c", period: "2026-11", paid: true, baseSalary: 4000, bonus: 0, advance: 0, deduction: 0 },
    { id: "d", period: "2026-10", paid: false, baseSalary: 4000, bonus: 0, advance: 0, deduction: 0 },
    { id: "e", period: "2026-11", paid: false, baseSalary: 1000.1, bonus: 0.2, advance: 0, deduction: 0 },
  ];
  const month = payrollPayable(rows, "2026-11");
  assert.deepEqual(month.payable.map((row) => row.id), ["a", "e"]);
  assert.deepEqual(month.empty.map((row) => row.id), ["b"]);
  assert.equal(month.total, 6000.3);
});

test("демо: после ликвидации выплаты новая выплата — новый ордер, старый остаётся", async () => {
  demoStore.reset();
  const row = demoStore.getState().payroll.find((item) => !item.paid);
  assert.ok(row);
  assert.equal((await demoStore.payPayroll(row.id)).ok, true);
  const first = demoStore.getState().cashTx[0];
  assert.equal(first.paymentId, payrollOrderLink(row.id));
  assert.equal((await demoStore.liquidateCash(first.id, "не тот месяц")).ok, true);
  assert.equal(demoStore.getState().payroll.find((item) => item.id === row.id).paid, false);
  assert.equal((await demoStore.payPayroll(row.id)).ok, true);
  const orders = demoStore.getState().cashTx.filter((tx) => payrollRowOfOrder(tx) === row.id);
  assert.equal(orders.length, 2);
  assert.notEqual(orders[0].id, orders[1].id);
  assert.notEqual(orders[0].number, orders[1].number);
  assert.deepEqual(orders.map((tx) => tx.status).sort(), ["liquidated", "posted"]);
  demoStore.reset();
});
