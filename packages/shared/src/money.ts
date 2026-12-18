import Decimal from "decimal.js";
import type { Currency } from "./types";

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export function round2(value: Decimal.Value): number {
  return new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

export function round3(value: Decimal.Value): number {
  return new Decimal(value).toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toNumber();
}

export function round4(value: Decimal.Value): number {
  return new Decimal(value).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber();
}

export function round8(value: Decimal.Value): number {
  return new Decimal(value).toDecimalPlaces(8, Decimal.ROUND_HALF_UP).toNumber();
}

export function add2(a: number, b: number): number {
  return round2(new Decimal(a).plus(b));
}

export function sub2(a: number, b: number): number {
  return round2(new Decimal(a).minus(b));
}

export function mul2(a: number, b: number): number {
  return round2(new Decimal(a).mul(b));
}

export function sum2(values: number[]): number {
  return round2(values.reduce((acc, value) => acc.plus(value), new Decimal(0)));
}

export const DEFAULT_USD_TO_TJS = 10.85;

/**
 * The sell quote is stored as dollars per one somoni (≈ 0,09), with 8 decimals. People say it the other way round,
 * somoni per dollar, as an exchange board does: 10,95 is stored as 1 / 10,95 = 0,09132420.
 */
export function sellQuoteOf(sellPriceTjs: number): number {
  return sellPriceTjs > 0 ? round8(new Decimal(1).div(sellPriceTjs)) : 0;
}

/** The sell price in somoni per dollar, as an exchange board shows it: 0,09132420 reads 10,95. */
export function sellPriceOf(sellTjsToUsd: number): number {
  return sellTjsToUsd > 0 ? round4(new Decimal(1).div(sellTjsToUsd)) : 0;
}

/**
 * The default sell quote mirrors the buy one: dollars are sold at the price they are bought, no spread. To 4 decimals
 * the mirror of 10,85 was 0,0922, i.e. 10,846 — a dollar sold cheaper than bought.
 */
export function sellOf(buy: number): number {
  return sellQuoteOf(buy);
}

export function equivalents(amount: number, currency: Currency, usdToTjs = DEFAULT_USD_TO_TJS) {
  if (currency === "USD") {
    return { usd: round2(amount), tjs: mul2(amount, usdToTjs), rate: usdToTjs };
  }
  const usd = round2(new Decimal(amount).div(usdToTjs));
  return { usd, tjs: round2(amount), rate: usdToTjs };
}

export function formatMoney(value: number, currency?: Currency): string {
  // Типографский минус «−», а не дефис: так пишутся отрицательные суммы в отчётах.
  const formatted = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .format(round2(value))
    .replace(/^-/, "\u2212");
  if (currency === "USD") return `${formatted} $`;
  if (currency === "TJS") return `${formatted} с.`;
  return formatted;
}

export function formatArea(value: number): string {
  const formatted = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(round2(value));
  return `${formatted} м²`;
}

export function formatQty(value: number): string {
  return new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(round3(value));
}

export function formatRate(value: number): string {
  return new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  }).format(round4(value));
}

export function formatDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-");
  if (!year || !month || !day) return iso;
  return `${day}.${month}.${year}`;
}

export function formatDateTime(iso: string): string {
  const date = formatDate(iso);
  const time = iso.slice(11, 16);
  return time ? `${date} ${time}` : date;
}

export function phoneDigits(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function whatsappHref(phone: string): string {
  return `https://wa.me/${phoneDigits(phone)}`;
}

export function telHref(phone: string): string {
  return `tel:+${phoneDigits(phone)}`;
}

export function toCsv(rows: string[][]): string {
  const lines = rows.map((row) =>
    row
      .map((cell) => {
        const value = cell ?? "";
        if (/[;"\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
        return value;
      })
      .join(";"),
  );
  return `\uFEFF${lines.join("\n")}`;
}

/**
 * Notification text written before sums and dates were formatted on the server: «100.00 USD», «4758.69 USD»,
 * «с 2026-12-09». Shown the same way as new records: «100,00 $», «09.12.2026».
 */
export function tidyMoneyText(text: string): string {
  return text
    .replace(/(-?\d+(?:\.\d+)?) (USD|TJS)\b/g, (_, amount: string, currency: Currency) => formatMoney(Number(amount), currency))
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, year: string, month: string, day: string) => `${day}.${month}.${year}`);
}
