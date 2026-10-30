import type { Currency } from "./types";

const UNITS_MALE = ["", "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять"];
const UNITS_FEMALE = ["", "одна", "две", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять"];
const TEENS = [
  "десять",
  "одиннадцать",
  "двенадцать",
  "тринадцать",
  "четырнадцать",
  "пятнадцать",
  "шестнадцать",
  "семнадцать",
  "восемнадцать",
  "девятнадцать",
];
const TENS = ["", "", "двадцать", "тридцать", "сорок", "пятьдесят", "шестьдесят", "семьдесят", "восемьдесят", "девяносто"];
const HUNDREDS = ["", "сто", "двести", "триста", "четыреста", "пятьсот", "шестьсот", "семьсот", "восемьсот", "девятьсот"];

type Forms = readonly [one: string, few: string, many: string];

/** Russian noun agreement: 1 доллар, 2 доллара, 5 долларов, but 11 долларов. */
function form(value: number, forms: Forms): string {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 14) return forms[2];
  const mod10 = value % 10;
  if (mod10 === 1) return forms[0];
  if (mod10 >= 2 && mod10 <= 4) return forms[1];
  return forms[2];
}

function underThousand(value: number, female: boolean): string {
  const units = female ? UNITS_FEMALE : UNITS_MALE;
  const words: string[] = [];
  const hundreds = Math.floor(value / 100);
  if (hundreds) words.push(HUNDREDS[hundreds]!);
  const rest = value % 100;
  if (rest >= 10 && rest < 20) {
    words.push(TEENS[rest - 10]!);
  } else {
    if (rest >= 20) words.push(TENS[Math.floor(rest / 10)]!);
    if (rest % 10) words.push(units[rest % 10]!);
  }
  return words.join(" ");
}

const SCALES: ReadonlyArray<{ divisor: number; forms: Forms; female: boolean }> = [
  { divisor: 1_000_000_000, forms: ["миллиард", "миллиарда", "миллиардов"], female: false },
  { divisor: 1_000_000, forms: ["миллион", "миллиона", "миллионов"], female: false },
  { divisor: 1_000, forms: ["тысяча", "тысячи", "тысяч"], female: true },
];

function integerWords(value: number): string {
  if (value === 0) return "ноль";
  const parts: string[] = [];
  let rest = Math.floor(value);
  for (const scale of SCALES) {
    const count = Math.floor(rest / scale.divisor);
    rest %= scale.divisor;
    if (!count) continue;
    parts.push(`${underThousand(count, scale.female)} ${form(count, scale.forms)}`);
  }
  if (rest) parts.push(underThousand(rest, false));
  return parts.join(" ");
}

const MONEY_FORMS: Record<Currency, { unit: Forms; fraction: Forms }> = {
  USD: { unit: ["доллар США", "доллара США", "долларов США"], fraction: ["цент", "цента", "центов"] },
  TJS: { unit: ["сомони", "сомони", "сомони"], fraction: ["дирам", "дирама", "дирамов"] },
};

/** «Сумма прописью» for a cash order: whole units in words, the fraction as two digits. */
export function amountInWords(amount: number, currency: Currency): string {
  const total = Math.max(0, Math.round(amount * 100));
  const whole = Math.floor(total / 100);
  const fraction = total % 100;
  const forms = MONEY_FORMS[currency];
  const text = `${integerWords(whole)} ${form(whole, forms.unit)} ${String(fraction).padStart(2, "0")} ${form(fraction, forms.fraction)}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
