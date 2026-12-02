import { mul2, round2, type Currency } from "@wedom/shared";

export function parseAmount(raw: string) {
  const value = Number(raw.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(value) ? value : Number.NaN;
}

/**
 * A sum typed by hand, as the API takes it: digits with a comma or a dot, at most two decimals. An empty field is not
 * judged here: the form decides whether empty means zero or is missing.
 */
export function amountInputProblem(raw: string, example = "1500 или 1500,50"): string | null {
  const text = raw.replace(/\s/g, "");
  if (!text) return null;
  if (text.startsWith("-")) return "Сумма не может быть меньше нуля";
  if (!/^\d+(?:[.,]\d+)?$/.test(text)) return `Введите число, например ${example}`;
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) return "Не больше двух знаков после запятой";
  return null;
}

/** The number of a field that passed amountInputProblem; empty reads as zero. */
export function amountInput(raw: string): number {
  const text = raw.replace(/\s/g, "");
  if (!text) return 0;
  const value = parseAmount(text);
  return Number.isFinite(value) ? value : 0;
}

export function toCurrency(amount: number, from: Currency, to: Currency, rate: number) {
  if (from === to || !(rate > 0)) return amount;
  if (to === "TJS") return mul2(amount, rate);
  return round2(amount / rate);
}
