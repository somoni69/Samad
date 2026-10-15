import { mul2, round2, type Currency } from "@wedom/shared";

export function parseAmount(raw: string) {
  const value = Number(raw.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(value) ? value : Number.NaN;
}

export function toCurrency(amount: number, from: Currency, to: Currency, rate: number) {
  if (from === to || !(rate > 0)) return amount;
  if (to === "TJS") return mul2(amount, rate);
  return round2(amount / rate);
}
