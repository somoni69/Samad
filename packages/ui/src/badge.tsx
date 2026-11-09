import type { ReactNode } from "react";

// Тона — переменные статусов из globals.css (--s-*), поэтому бейдж верен в светлой и тёмной теме.
const TONES = {
  available: { background: "var(--s-free-bg)", border: "var(--s-free-line)", color: "var(--s-free-ink)" },
  reserved: { background: "var(--s-res-bg)", border: "var(--s-res-line)", color: "var(--s-res-ink)" },
  installment: { background: "var(--s-ins-bg)", border: "var(--s-ins-line)", color: "var(--s-ins-ink)" },
  sold: { background: "var(--s-sold-bg)", border: "var(--s-sold-line)", color: "var(--s-sold-ink)" },
  overdue: { background: "var(--s-over-bg)", border: "var(--s-over-line)", color: "var(--s-over-ink)" },
  neutral: { background: "var(--c-paper-3)", border: "var(--c-rule-2)", color: "var(--c-ink)" },
} as const;

export type BadgeTone = keyof typeof TONES;

export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  const palette = TONES[tone];
  return (
    <span
      className="inline-flex h-[22px] items-center whitespace-nowrap px-2 text-[12px] font-medium leading-none"
      data-tone={tone} style={{ background: palette.background, color: palette.color, border: `1px solid var(--badge-line, ${palette.border})`, borderRadius: "var(--r-pill, 2px)" }}
    >
      {children}
    </span>
  );
}

export const STATUS_LABEL = {
  available: "В продаже",
  reserved: "В оформлении",
  installment: "В рассрочке",
  sold: "Продано",
} as const;
