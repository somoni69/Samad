// Utilities rules shared by the API, the demo store and the screen: month, tariff, payment, billed units, order link.
import assert from "node:assert/strict";
import { test } from "node:test";
import shared from "../dist/index.js";

const {
  countForm,
  demoStore,
  housingAccrual,
  housingBillable,
  housingChargeOfOrder,
  housingOrderLink,
  housingPayProblem,
  housingPeriodProblem,
  housingTariffProblem,
  payrollPeriodProblem,
} = shared;
const plain = (text) => String(text ?? "").replace(/ /g, " ");

test("квартплату и зарплату начисляют за текущий или прошедший месяц", () => {
  assert.equal(housingPeriodProblem("2026-11", "2026-11-28"), null);
  assert.match(housingPeriodProblem("2026-12", "2026-11-28"), /квартплату начисляют/);
  assert.match(payrollPeriodProblem("2026-12", "2026-11-28"), /зарплату начисляют/);
  assert.equal(housingPeriodProblem("2026-13", "2026-11-28"), "Такого месяца нет");
});

test("тариф: больше нуля и не больше двух знаков, как хранит база", () => {
  assert.equal(housingTariffProblem(3.4), null);
  assert.equal(housingTariffProblem(3.45), null);
  assert.match(housingTariffProblem(3.375), /двух знаков/);
  assert.match(housingTariffProblem(0), /больше нуля/);
  assert.match(housingTariffProblem(Number.NaN), /больше нуля/);
});

test("оплата не больше долга и не урезается", () => {
  assert.equal(housingPayProblem(245, 245), null);
  assert.equal(plain(housingPayProblem(245.01, 245)), "Сумма больше долга: осталось 245,00 с.");
  assert.match(housingPayProblem(0, 245), /больше нуля/);
});

test("начисляют сданным блокам, кроме паркинга; предпросмотр считает по каждому помещению", () => {
  const blocks = [
    { id: "b1", constructionStatus: "commissioned" },
    { id: "b2", constructionStatus: "building" },
  ];
  const units = [
    { id: "u1", blockId: "b1", category: "apartment", areaSqm: 50 },
    { id: "u2", blockId: "b1", category: "apartment", areaSqm: 72.55 },
    { id: "u3", blockId: "b1", category: "parking", areaSqm: 15 },
    { id: "u4", blockId: "b2", category: "apartment", areaSqm: 60 },
    { id: "u5", blockId: "b1", category: "commercial", areaSqm: 33.33 },
  ];
  const billable = housingBillable(units, blocks);
  assert.deepEqual(billable.map((unit) => unit.id), ["u1", "u2", "u5"]);
  const month = housingAccrual(billable, [{ unitId: "u1", period: "2026-11" }, { unitId: "u2", period: "2026-10" }], "2026-11", 3.33);
  assert.deepEqual(month.fresh.map((unit) => unit.id), ["u2", "u5"]);
  assert.equal(month.existing, 1);
  assert.equal(month.area, 105.88);
  // 72,55 × 3,33 = 241,59; 33,33 × 3,33 = 110,99 — по помещению, а не от общей площади (352,58).
  assert.equal(month.total, 352.58);
});

test("ордер оплаты находит своё начисление", () => {
  assert.equal(housingChargeOfOrder({ paymentId: housingOrderLink("h-u1-2026-11") }), "h-u1-2026-11");
  assert.equal(housingChargeOfOrder({ paymentId: "payroll:payr-1" }), null);
  assert.equal(housingChargeOfOrder({ paymentId: null }), null);
});

test("числа и слова", () => {
  const forms = ["помещение", "помещения", "помещений"];
  assert.deepEqual([1, 2, 5, 11, 12, 21, 22, 25, 111, 112].map((n) => countForm(n, forms)), [
    "помещение", "помещения", "помещений", "помещений", "помещений", "помещение", "помещения", "помещений", "помещений", "помещений",
  ]);
});

test("демо: больше долга не принимается, ордер называет квартиру и месяц, ликвидация возвращает долг", async () => {
  demoStore.reset();
  const state = demoStore.getState();
  const charge = state.housingCharges.find((row) => row.charged - row.paid > 1);
  assert.ok(charge);
  const debt = Math.round((charge.charged - charge.paid) * 100) / 100;
  const over = await demoStore.payHousing(charge.id, debt + 1);
  assert.equal(over.ok, false);
  assert.match(over.reason, /больше долга/);
  assert.equal((await demoStore.payHousing(charge.id, 1)).ok, true);
  const order = demoStore.getState().cashTx[0];
  assert.equal(order.paymentId, housingOrderLink(charge.id));
  assert.match(order.purpose, /^Квартплата: .*кв\. .* за [а-я]{3} \d{4}$/);
  assert.equal((await demoStore.liquidateCash(order.id, "ошибка")).ok, true);
  assert.equal(demoStore.getState().housingCharges.find((row) => row.id === charge.id).paid, charge.paid);
  assert.equal((await demoStore.accrueHousing("2099-01", 3.4)).ok, false);
  assert.equal((await demoStore.accrueHousing(state.today.slice(0, 7), 3.375)).ok, false);
  assert.equal((await demoStore.addHousingRequest({ unitId: charge.unitId, text: "Течёт кран", phone: "12" })).ok, false);
  demoStore.reset();
});
