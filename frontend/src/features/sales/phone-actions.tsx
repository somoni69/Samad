"use client";

import { Icon } from "@/components/icons/icon";
import { normalizePhone, telHref, whatsappHref } from "@wedom/shared";

/** Номер — сразу ссылка на звонок, рядом один значок WhatsApp: в строке таблицы больше ничего не нужно. */
export function PhoneActions({ phone, wrap = false }: { phone: string; wrap?: boolean }) {
  if (!phone) return <span className="text-muted">—</span>;
  return (
    <span className={wrap ? "inline-flex flex-wrap items-center gap-1.5" : "inline-flex items-center gap-1.5 whitespace-nowrap"}>
      <a href={telHref(phone)} aria-label={`Позвонить ${phone}`} onClick={(event) => event.stopPropagation()} className="wedom-phone num">
        {normalizePhone(phone)}
      </a>
      <a
        href={whatsappHref(phone)}
        target="_blank"
        rel="noreferrer"
        aria-label={`WhatsApp ${phone}`}
        title="WhatsApp"
        onClick={(event) => event.stopPropagation()}
        className="wedom-wa"
      >
        <Icon name="whatsapp-logo" size={13} aria-hidden />
      </a>
    </span>
  );
}
