// Exchange rules shared by the API, the demo store and the screens: the sell price, the two legs, what a rate may be.
import assert from "node:assert/strict";
import { test } from "node:test";
import shared from "../dist/index.js";

const { demoStore, exchangeLegs, rateJumpPercent, rateNote, rateSpreadProblem, sellOf, sellPriceOf, sellQuoteOf } = shared;
const plain = (text) => String(text ?? "").replace(/ /g, " ");

test("продажа хранится долларами за сомони с 8 знаками и читается сомони за доллар", () => {
  assert.equal(sellQuoteOf(10.95), 0.0913242);
  assert.equal(sellPriceOf(0.0913242), 10.95);
  // Четыре знака теряли цену: 10,95 становилось 10,9529.
  assert.equal(sellPriceOf(0.0913), 10.9529);
});

test("зеркало покупки продаёт доллар ровно по цене покупки, а не дешевле", () => {
  assert.equal(sellPriceOf(sellOf(10.85)), 10.85);
  assert.equal(rateSpreadProblem(10.85, sellOf(10.85)), null);
  // Старое зеркало до 4 знаков: 0,0922 = 10,846 — продажа дешевле покупки.
  assert.match(plain(rateSpreadProblem(10.85, 0.0922)), /Продажа 10,8460 дешевле покупки 10,8500/);
  assert.equal(rateSpreadProblem(10.85, sellQuoteOf(10.95)), null);
});

test("обмен: сомони в доллары по продаже, доллары в сомони по покупке", () => {
  const quotes = { buy: 10.85, sell: sellQuoteOf(10.95) };
  assert.deepEqual(exchangeLegs(100000, "TJS", quotes), { rate: 10.95, usd: 9132.42, tjs: 100000, incoming: 9132.42 });
  assert.deepEqual(exchangeLegs(1000, "USD", quotes), { rate: 10.85, usd: 1000, tjs: 10850, incoming: 10850 });
  assert.deepEqual(exchangeLegs(0.01, "USD", quotes), { rate: 10.85, usd: 0.01, tjs: 0.11, incoming: 0.11 });
});

test("скачок курса и запись в журнал", () => {
  assert.equal(Math.round(rateJumpPercent(108.5, 10.85)), 900);
  assert.equal(rateJumpPercent(10.9, 0), 0);
  assert.equal(plain(rateNote(10.85, sellQuoteOf(10.95))), "покупка 10,8500 · продажа 10,9500 с. за 1 $");
});

test("демо: курс дешевле покупки не сохраняется, обмен считает как сервер, ликвидация возвращает оба счёта", async () => {
  demoStore.reset();
  assert.equal((await demoStore.addExchangeRate(10.85, 10.8)).ok, false);
  assert.equal((await demoStore.addExchangeRate(10.85, 10.95)).ok, true);
  const state = demoStore.getState();
  const rate = state.rates.at(-1);
  assert.equal(rate.sellTjsToUsd, 0.0913242);
  const from = state.accounts.find((row) => row.currency === "TJS" && row.balance >= 1095);
  const to = state.accounts.find((row) => row.currency === "USD");
  assert.ok(from && to);
  const before = [from.balance, to.balance];
  const posted = await demoStore.postCash({ type: "exchange", accountId: from.id, counterAccountId: to.id, amount: 1095, currency: "TJS", purpose: "обмен", txDate: state.today });
  assert.equal(posted.ok, true);
  const order = demoStore.getState().cashTx[0];
  assert.deepEqual([order.exchangeRate, order.amountUsd, order.amountTjs], [10.95, 100, 1095]);
  const after = demoStore.getState().accounts;
  assert.equal(after.find((row) => row.id === to.id).balance, Math.round((before[1] + 100) * 100) / 100);
  assert.equal((await demoStore.liquidateCash(order.id, "ошибка")).ok, true);
  const back = demoStore.getState().accounts;
  assert.deepEqual([back.find((row) => row.id === from.id).balance, back.find((row) => row.id === to.id).balance], before);
  demoStore.reset();
});
