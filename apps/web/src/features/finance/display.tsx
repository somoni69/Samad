"use client";

import { formatArea, formatMoney, formatQty, telHref, whatsappHref, type Currency } from "@wedom/shared";
import { formatCount, percentText } from "./labels";

export function Money({ value, currency }: { value: number; currency?: Currency }) {
  return <span className="num whitespace-nowrap">{formatMoney(value, currency)}</span>;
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
  if (!phone.trim()) return <>—</>;
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <a className="text-ink" href={telHref(phone)}>
        {phone}
      </a>
      <a className="text-secondary" href={whatsappHref(phone)} target="_blank" rel="noopener noreferrer">
        WhatsApp
      </a>
    </span>
  );
}
