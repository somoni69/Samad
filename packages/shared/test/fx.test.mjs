// Exchange rules shared by the API and the screens: the sell price, the two legs, what a rate may be.
import assert from "node:assert/strict";
import { test } from "node:test";
import shared from "../dist/index.js";

const { exchangeLegs, rateJumpPercent, rateNote, rateSpreadProblem, sellOf, sellPriceOf, sellQuoteOf } = shared;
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

