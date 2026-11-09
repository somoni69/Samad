"use client";

import { telHref, whatsappHref } from "@wedom/shared";

export function PhoneActions({ phone, wrap = false }: { phone: string; wrap?: boolean }) {
  if (!phone) return <span className="text-muted">—</span>;
  return (
    <span className={wrap ? "inline-flex flex-wrap items-center gap-1" : "inline-flex items-center gap-1 whitespace-nowrap"}>
      <span className="num">{phone}</span>
      <a
        href={whatsappHref(phone)}
        target="_blank"
        rel="noreferrer"
        aria-label={`WhatsApp ${phone}`}
        onClick={(event) => event.stopPropagation()}
        className="inline-flex h-6 items-center border border-line bg-surface px-1.5 text-[11px] font-medium text-ink"
        style={{ borderRadius: "var(--r-ctl)" }}
      >
        WhatsApp
      </a>
      <a
        href={telHref(phone)}
        aria-label={`Позвонить ${phone}`}
        onClick={(event) => event.stopPropagation()}
        className="inline-flex h-6 items-center border border-line bg-surface px-1.5 text-[11px] font-medium text-ink"
        style={{ borderRadius: "var(--r-ctl)" }}
      >
        Звонок
      </a>
    </span>
  );
}
