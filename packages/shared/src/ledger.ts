import { add2, round2, sellOf, sub2, DEFAULT_USD_TO_TJS } from "./money";
import type { ClientPayment, AppState, ScheduleItem } from "./types";

const RATE = DEFAULT_USD_TO_TJS;

/** Fills each contract's schedule from its posted payments in date order; the down payment is not part of it. */
export function allocate<
  I extends Pick<ScheduleItem, "contractId" | "plannedAmount" | "paidAmount">,
  P extends Pick<ClientPayment, "contractId" | "status" | "paymentType" | "paidAt" | "amount">,
>(items: I[], payments: P[]) {
  const byContract = new Map<string, I[]>();
  for (const item of items) {
    const list = byContract.get(item.contractId) ?? [];
    list.push(item);
    byContract.set(item.contractId, list);
  }
  for (const list of byContract.values()) {
    for (const item of list) item.paidAmount = 0;
    // The down payment is already excluded from the schedule principal; every other posted payment fills it.
    const posted = payments
      .filter((payment) => payment.contractId && payment.status === "posted" && payment.paymentType !== "down" && payment.contractId === list[0]?.contractId)
      .sort((a, b) => a.paidAt.localeCompare(b.paidAt));
    for (const payment of posted) {
      let left = payment.amount;
      for (const item of list) {
        const gap = round2(sub2(item.plannedAmount, item.paidAmount));
        if (gap <= 0 || left <= 0) continue;
        const take = Math.min(gap, left);
        item.paidAmount = add2(item.paidAmount, take);
        left = round2(sub2(left, take));
      }
    }
  }
}

export function reallocate(state: AppState): AppState {
  allocate(state.scheduleItems, state.payments);
  return state;
}

export function rateOn(state: AppState): number {
  return rateOnAt(state, state.today);
}

/** Rate in effect on a document date; a document dated before the first quote uses the default rate. */
export function rateOnAt(state: AppState, date: string): number {
  return quotesOnAt(state, date).buy;
}

/** Both office quotes in effect on a date: buy prices USD→TJS, sell prices what the client gets in dollars. */
export function quotesOnAt(state: AppState, date: string): { buy: number; sell: number } {
  const day = date.slice(0, 10);
  // effectiveFrom carries a time of day, so both sides are compared as calendar dates:
  // a quote entered this morning must already apply to a document dated today.
  const quoted = state.rates
    .filter((rate) => rate.effectiveFrom.slice(0, 10) <= day)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
    .at(-1);
  const buy = quoted && quoted.buyUsdToTjs > 0 ? quoted.buyUsdToTjs : RATE;
  return { buy, sell: quoted && quoted.sellTjsToUsd > 0 ? quoted.sellTjsToUsd : sellOf(buy) };
}
