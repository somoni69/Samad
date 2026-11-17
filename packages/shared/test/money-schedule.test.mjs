// Money arithmetic and the installment schedule: pure functions the API and the CRM both rely on.
// Runs on the built package: `pnpm --filter @wedom/shared build` first (`pnpm test` does it).
import assert from "node:assert/strict";
import { test } from "node:test";
import shared from "../dist/index.js";

const { round2, add2, sub2, mul2, sum2, equivalents, sellOf, addMonths, buildEqualSchedule, allocate, textMatches } = shared;

test("деньги считаются без ошибок двоичной дроби", () => {
  assert.equal(add2(0.1, 0.2), 0.3);
  assert.equal(sub2(1, 0.9), 0.1);
  assert.equal(mul2(19.99, 3), 59.97);
  assert.equal(sum2(Array(10).fill(0.1)), 1);
  // Half goes up, as an accountant rounds, not to the nearest even.
  assert.equal(round2(1.005), 1.01);
  assert.equal(round2(2.675), 2.68);
});

test("эквиваленты в двух валютах", () => {
  assert.deepEqual(equivalents(100, "USD", 10.85), { usd: 100, tjs: 1085, rate: 10.85 });
  assert.deepEqual(equivalents(1085, "TJS", 10.85), { usd: 100, tjs: 1085, rate: 10.85 });
  assert.equal(equivalents(100, "TJS", 10.85).usd, 9.22);
  assert.ok(sellOf(10.85) > 0);
});

test("месяц вперёд не перескакивает через короткий месяц", () => {
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonths("2024-01-31", 1), "2024-02-29");
  assert.equal(addMonths("2026-11-15", 2), "2027-01-15");
  assert.equal(addMonths("2026-05-31", 0), "2026-05-31");
});

test("график: сумма платежей равна долгу до копейки", () => {
  for (const [principal, count] of [[45000, 7], [100, 3], [0.05, 3], [999999.99, 36], [1, 1], [10000, 12]]) {
    const rows = buildEqualSchedule(principal, count, "2026-01-31");
    assert.equal(rows.length, count);
    assert.equal(sum2(rows.map((row) => row.plannedAmount)), principal, `${principal} на ${count}`);
    assert.deepEqual(rows.map((row) => row.installmentNumber), Array.from({ length: count }, (_, index) => index + 1));
    assert.ok(rows.every((row) => row.plannedAmount >= 0), "платёж не бывает отрицательным");
  }
});

test("график: равные платежи, остаток от деления уходит в последний", () => {
  const rows = buildEqualSchedule(45000, 7, "2026-01-31");
  assert.deepEqual(rows.slice(0, 6).map((row) => row.plannedAmount), Array(6).fill(6428.57));
  assert.equal(rows[6].plannedAmount, 6428.58);
  assert.deepEqual(rows.slice(0, 4).map((row) => row.dueDate), ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
});

test("график: без долга или без платежей графика нет", () => {
  assert.deepEqual(buildEqualSchedule(0, 12, "2026-01-01"), []);
  assert.deepEqual(buildEqualSchedule(1000, 0, "2026-01-01"), []);
});

const items = () => [1, 2, 3].map(() => ({ contractId: "c1", plannedAmount: 1000, paidAmount: 0 }));
const payment = (amount, extra = {}) => ({ contractId: "c1", status: "posted", paymentType: "installment", paidAt: "2026-02-01", amount, ...extra });

test("разнесение: платёж закрывает график по порядку", () => {
  const schedule = items();
  allocate(schedule, [payment(1500)]);
  assert.deepEqual(schedule.map((row) => row.paidAmount), [1000, 500, 0]);
});

test("разнесение: первый взнос и ликвидированный платёж в график не идут", () => {
  const schedule = items();
  allocate(schedule, [payment(5000, { paymentType: "down" }), payment(700, { status: "liquidated" }), payment(300)]);
  assert.deepEqual(schedule.map((row) => row.paidAmount), [300, 0, 0]);
});

test("разнесение: чужой договор не трогает этот, пересчёт начинается с нуля", () => {
  const schedule = items();
  schedule[0].paidAmount = 999;
  allocate(schedule, [payment(400, { contractId: "c2" }), payment(250), payment(250)]);
  assert.deepEqual(schedule.map((row) => row.paidAmount), [500, 0, 0]);
});

test("разнесение: оплачено не больше, чем запланировано", () => {
  const schedule = items();
  allocate(schedule, [payment(3000)]);
  assert.deepEqual(schedule.map((row) => row.paidAmount), [1000, 1000, 1000]);
});

test("поиск по телефону находит номер слитно и с разбивкой", () => {
  assert.ok(textMatches("+992 90 111 22 33", "901112233"));
  assert.ok(textMatches("+992901112233", "90 111 22"));
  assert.ok(textMatches("Рахимов Фарход", "рахим"));
  assert.ok(!textMatches("+992 90 111 22 33", "905554433"));
});
