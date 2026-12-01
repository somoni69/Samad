// Utilities rules shared by the API and the screen: month, tariff, payment, billed units, order link.
import assert from "node:assert/strict";
import { test } from "node:test";
import shared from "../dist/index.js";

const {
  countForm,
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

