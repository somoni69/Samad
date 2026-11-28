// Currency exchange rules shared by the API, the demo store and the screens: the two legs of an exchange, what a rate
// may be, and how a rate reads in the journal.
import Decimal from "decimal.js";
import { formatRate, mul2, round2, sellPriceOf } from "./money";
import type { CashType, Currency } from "./types";

export interface Quotes {
  /** Somoni per dollar when the office buys dollars: values every dollar income and pays out somoni for dollars. */
  buy: number;
  /** Dollars per somoni when the office sells dollars (stored form of the sell price). */
  sell: number;
}

/**
 * The two legs of an exchange. Dollars into somoni go at the buy price; somoni into dollars at the sell price. The row
 * keeps the traded price (somoni per dollar) as its rate, so its amounts can be recomputed from it.
 */
export function exchangeLegs(amount: number, from: Currency, quotes: Quotes): { rate: number; usd: number; tjs: number; incoming: number } {
  if (from === "USD") {
    const tjs = mul2(amount, quotes.buy);
    return { rate: quotes.buy, usd: round2(amount), tjs, incoming: tjs };
  }
  const rate = sellPriceOf(quotes.sell);
  const usd = rate > 0 ? round2(new Decimal(amount).div(rate)) : 0;
  return { rate, usd, tjs: round2(amount), incoming: usd };
}

/** An office never sells a dollar cheaper than it buys one: every exchange of somoni into dollars would lose money. */
export function rateSpreadProblem(buy: number, sellTjsToUsd: number): string | null {
  const price = sellPriceOf(sellTjsToUsd);
  if (price > 0 && price < buy - 0.00005) {
    return `Продажа ${formatRate(price)} дешевле покупки ${formatRate(buy)}: на каждом обмене сомони на доллары касса теряла бы деньги`;
  }
  return null;
}

/** How far a new buy quote is from the one in effect, in percent: a typo (108,5 for 10,85) shows up at once. */
export function rateJumpPercent(next: number, current: number | null | undefined): number {
  if (!current || !(current > 0) || !(next > 0)) return 0;
  return Math.abs(next - current) / current * 100;
}

/** «покупка 10,8500 · продажа 10,9500 с. за 1 $» for the journal and the screens. */
export function rateNote(buy: number, sellTjsToUsd: number): string {
  return `покупка ${formatRate(buy)} · продажа ${formatRate(sellPriceOf(sellTjsToUsd))} с. за 1 $`;
}

/** One wording for the four kinds of cash orders in the journal of actions and on the screens. */
export const CASH_TYPE_NAMES: Record<CashType, string> = {
  income: "Приход",
  expense: "Расход",
  exchange: "Обмен",
  transfer: "Перевод",
};
