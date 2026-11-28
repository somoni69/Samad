// Utilities (квартплата) rules shared by the API, the demo store and the screen: which month and tariff may be
// accrued, which units are billed, what a payment may be, and how a cash order points back at its charge.
import { accrualPeriodProblem } from "./dates";
import { formatMoney, mul2, round2, sum2 } from "./money";

/** The cash order of a payment carries its charge in `paymentId`: liquidating the order takes the sum off the charge. */
export const HOUSING_ORDER_LINK = "housing:";

export function housingOrderLink(chargeId: string): string {
  return `${HOUSING_ORDER_LINK}${chargeId}`;
}

export function housingChargeOfOrder(order: { paymentId: string | null }): string | null {
  if (!order.paymentId?.startsWith(HOUSING_ORDER_LINK)) return null;
  return order.paymentId.slice(HOUSING_ORDER_LINK.length) || null;
}

export function housingPeriodProblem(period: string, today: string): string | null {
  return accrualPeriodProblem(period, today, "квартплату");
}

/**
 * Tariff in somoni per m²: positive and with at most two decimals. The database keeps two, so 3,375 was stored as 3,38
 * while the sum was counted at 3,375, and the receipt did not add up.
 */
export function housingTariffProblem(tariff: number): string | null {
  if (!Number.isFinite(tariff) || !(tariff > 0)) return "Тариф должен быть больше нуля";
  if (Math.abs(round2(tariff) - tariff) > 1e-9) return "Тариф — не больше двух знаков после запятой";
  return null;
}

/** A payment is more than zero and not more than the debt: a larger sum is refused, never cut down to the debt. */
export function housingPayProblem(amount: number, debt: number): string | null {
  if (!Number.isFinite(amount) || !(amount > 0)) return "Сумма должна быть больше нуля";
  if (amount > debt + 0.001) return `Сумма больше долга: осталось ${formatMoney(debt, "TJS")}`;
  return null;
}

/** Units that get a charge: those of commissioned blocks, everything except parking. */
export function housingBillable<U extends { blockId: string; category: string }>(
  units: readonly U[],
  blocks: readonly { id: string; constructionStatus: string }[],
): U[] {
  const commissioned = new Set(blocks.filter((block) => block.constructionStatus === "commissioned").map((block) => block.id));
  return units.filter((unit) => commissioned.has(unit.blockId) && unit.category !== "parking");
}

/** What «Начислить» would do for a month at a tariff: the units that get a charge, how many have one, the sum. */
export function housingAccrual<U extends { id: string; areaSqm: number }>(
  billable: readonly U[],
  charges: readonly { unitId: string; period: string }[],
  period: string,
  tariff: number,
): { fresh: U[]; existing: number; area: number; total: number } {
  const charged = new Set(charges.filter((charge) => charge.period === period).map((charge) => charge.unitId));
  const fresh = billable.filter((unit) => !charged.has(unit.id));
  return {
    fresh,
    existing: billable.length - fresh.length,
    area: round2(sum2(fresh.map((unit) => unit.areaSqm))),
    total: tariff > 0 ? sum2(fresh.map((unit) => mul2(unit.areaSqm, tariff))) : 0,
  };
}
