import type { LeadSource, LeadStage, PaymentType, Unit, UnitCategory, UnitStatus } from "@wedom/shared";

// Modal lives in @wedom/ui, outside the Tailwind scan. Keep these tokens here so the overlay stacks above the journal.
export const MODAL_LAYER = "z-50 bg-scrim";

export const LEAD_STAGES: LeadStage[] = ["new", "progress", "showing", "reserve", "contract", "lost"];

export const STAGE_LABEL: Record<LeadStage, string> = {
  new: "Новая",
  progress: "В работе",
  showing: "Показ",
  reserve: "Бронь",
  contract: "Договор",
  lost: "Отказ",
};

/** Метка этапа воронки — токены темы (globals.css), поэтому верна и в светлой, и в тёмной. */
export const STAGE_MARK: Record<LeadStage, string> = {
  new: "var(--c-field)",
  progress: "var(--c-ink-2)",
  showing: "var(--c-action)",
  reserve: "var(--s-res-line)",
  contract: "var(--s-sold-line)",
  lost: "var(--c-bad)",
};

export const SOURCE_LABEL: Record<LeadSource, string> = {
  instagram: "Инстаграм",
  facebook: "Facebook",
  site: "Сайт",
  call: "Звонок",
  banner: "Баннер",
};

/** Тон пилюли источника — по названиям тонов .task-chip в globals.css. */
export const SOURCE_TONE: Record<LeadSource, string> = {
  instagram: "ig",
  facebook: "fb",
  site: "site",
  call: "call",
  banner: "banner",
};

export const PAYMENT_LABEL: Record<PaymentType, string> = {
  down: "Первоначальный взнос",
  installment: "Рассрочка",
  full: "Полная оплата",
  reserve: "Бронь",
};

export const DOC_LABEL = {
  posted: "Проведён",
  liquidated: "Ликвидирован",
} as const;

export const CATEGORY_LABEL: Record<UnitCategory, string> = {
  apartment: "Квартира",
  penthouse: "Пентхаус",
  commercial: "Коммерция",
  parking: "Паркинг",
  storage: "Кладовая",
};

export const CONTRACT_LABEL = {
  active: "Действует",
  completed: "Закрыт",
  terminated: "Расторгнут",
  reissued: "Переоформлен",
} as const;

export const SCHEDULE_LABEL = {
  pending: "Ожидает",
  partial: "Частично",
  paid: "Оплачен",
  overdue: "Просрочен",
} as const;

export const SCHEDULE_TONE = {
  pending: "available",
  partial: "installment",
  paid: "sold",
  overdue: "overdue",
} as const;

/** Цвета клеток шахматки — переменные статусов (--s-*) из globals.css; переключаются темой. */
export const UNIT_PAINT: Record<UnitStatus, { background: string; border: string; color: string; dot: string }> = {
  available: { background: "var(--u-free-bg, var(--s-free-bg))", border: "var(--u-free-line, var(--s-free-line))", color: "var(--u-free-ink, var(--s-free-ink))", dot: "var(--u-free-bg, var(--s-free-line))" },
  reserved: { background: "var(--u-res-bg, var(--s-res-bg))", border: "var(--u-res-line, var(--s-res-line))", color: "var(--u-res-ink, var(--s-res-ink))", dot: "var(--u-res-bg, var(--s-res-line))" },
  installment: { background: "var(--u-ins-bg, var(--s-ins-bg))", border: "var(--u-ins-line, var(--s-ins-line))", color: "var(--u-ins-ink, var(--s-ins-ink))", dot: "var(--u-ins-bg, var(--s-ins-line))" },
  sold: { background: "var(--u-sold-bg, var(--s-sold-bg))", border: "var(--u-sold-line, var(--s-sold-line))", color: "var(--u-sold-ink, var(--s-sold-ink))", dot: "var(--u-sold-dot, var(--s-sold-line))" },
};

/** Бронь читается штриховкой поверх тона — как на архитектурном чертеже. */
export const RESERVED_HATCH = "repeating-linear-gradient(45deg, color-mix(in oklch, var(--s-res-line) 55%, transparent) 0 1px, transparent 1px 7px)";

/** Свободная квартира отмечена тонкой изумрудной кромкой слева. */
export const AVAILABLE_MARKER = "var(--c-accent)";

export function unitRoomsLabel(unit: Pick<Unit, "category" | "rooms">): string {
  if (unit.category === "commercial") return "Коммерция";
  if (unit.category === "parking") return "Паркинг";
  if (unit.category === "storage") return "Кладовая";
  if (unit.category === "penthouse") return `${unit.rooms} ком.`;
  if (unit.rooms > 0) return `${unit.rooms} ком.`;
  return "—";
}
