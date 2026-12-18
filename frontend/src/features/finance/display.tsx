"use client";

import { formatArea, formatMoney, formatQty, type Currency } from "@wedom/shared";
import { PhoneActions } from "@/features/sales/phone-actions";
import { formatCount, percentText } from "./labels";

const CURRENCY_SIGN: Record<Currency, string> = { USD: "$", TJS: "с." };

/** Amount and sign are split so a right-aligned column lines up on the decimal separator. */
export function Money({ value, currency }: { value: number; currency?: Currency }) {
  const sign = currency ? CURRENCY_SIGN[currency] : "";
  return (
    <span className="num inline-flex whitespace-nowrap">
      <span>{formatMoney(value)}</span>
      {sign ? <span className="ml-1 w-[1.1rem] shrink-0 text-left">{sign}</span> : null}
    </span>
  );
}

export function Count({ value }: { value: number }) {
  return <span className="num whitespace-nowrap">{formatCount(value)}</span>;
}

export function Percent({ value }: { value: number }) {
  return <span className="num whitespace-nowrap">{percentText(value)}</span>;
}

export function Area({ value }: { value: number }) {
  return <span className="num whitespace-nowrap">{formatArea(value)}</span>;
}

export function Qty({ value }: { value: number }) {
  return <span className="num whitespace-nowrap">{formatQty(value)}</span>;
}

export function PhoneLinks({ phone }: { phone: string }) {
  return phone.trim() ? <PhoneActions phone={phone} /> : <>—</>;
}
