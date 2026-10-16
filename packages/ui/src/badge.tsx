import type { ReactNode } from "react";

const TONES = {
  available: { background: "#FFFFFF", border: "#94A3B8", color: "#1E293B" },
  reserved: { background: "#FEF9C3", border: "#CA8A04", color: "#713F12" },
  installment: { background: "#E0F2FE", border: "#0369A1", color: "#0C4A6E" },
  sold: { background: "#DCFCE7", border: "#15803D", color: "#14532D" },
  overdue: { background: "#FEE2E2", border: "#B91C1C", color: "#7F1D1D" },
  neutral: { background: "#ECEEF1", border: "#D8DCE2", color: "#111315" },
} as const;

export type BadgeTone = keyof typeof TONES;

export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  const palette = TONES[tone];
  return (
    <span
      className="inline-flex h-[22px] items-center whitespace-nowrap px-2 text-[12px] font-medium leading-none"
      style={{ background: palette.background, color: palette.color, border: `1px solid ${palette.border}`, borderRadius: 4 }}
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
