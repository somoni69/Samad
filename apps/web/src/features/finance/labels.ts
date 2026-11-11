import { formatMoney, sum2, type AccountType, type CashType, type Currency } from "@wedom/shared";

export const CASH_TYPE_LABEL: Record<CashType, string> = {
  income: "Приход",
  expense: "Расход",
  exchange: "Обмен",
  transfer: "Перевод",
};

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  cash: "Касса",
  safe: "Сейф",
  bank: "Банк",
  acquiring: "Эквайринг",
};

// Один список месяцев на экраны и на палитру: переход обещает строку, подписанную тем же словом, что и таблица.
export { periodLabel } from "@wedom/shared";

export function formatCount(value: number) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value);
}

export function percentText(value: number) {
  return `${formatMoney(value)} %`;
}

export function dash(value: string | null | undefined) {
  const text = value?.trim();
  return text ? text : "—";
}

export function formatCurrencyTotals(entries: { currency: Currency; amount: number }[]) {
  if (!entries.length) return "—";
  const parts: string[] = [];
  for (const currency of ["USD", "TJS"] as const) {
    const amounts = entries.filter((entry) => entry.currency === currency).map((entry) => entry.amount);
    if (!amounts.length) continue;
    parts.push(formatMoney(sum2(amounts), currency));
  }
  // Валюты — столбиком: «1 800,00 $ · 26 140,00 с.» одной строкой растягивал колонку итогов на 70–100 px, и таблица не
  // помещалась в экран. Строка «Итого» таблицы держит переводы строк (`whitespace-pre` в DataTable).
  return parts.join("\n") || "—";
}
