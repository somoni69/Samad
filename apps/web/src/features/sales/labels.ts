import type { LeadSource, LeadStage, PaymentType, Unit, UnitCategory, UnitStatus } from "@wedom/shared";

// Modal lives in @wedom/ui, outside the Tailwind scan. Keep these tokens here so the overlay stacks above the journal.
export const MODAL_LAYER = "z-50 bg-[#111315]/40";

export const LEAD_STAGES: LeadStage[] = ["new", "progress", "showing", "reserve", "contract", "lost"];

export const STAGE_LABEL: Record<LeadStage, string> = {
  new: "Новая",
  progress: "В работе",
  showing: "Показ",
  reserve: "Бронь",
  contract: "Договор",
  lost: "Отказ",
};

export const STAGE_MARK: Record<LeadStage, string> = {
  new: "#94A3B8",
  progress: "#1B365D",
  showing: "#0369A1",
  reserve: "#CA8A04",
  contract: "#15803D",
  lost: "#B91C1C",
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

export const UNIT_PAINT: Record<UnitStatus, { background: string; border: string; color: string }> = {
  available: { background: "#FFFFFF", border: "#94A3B8", color: "#1E293B" },
  reserved: { background: "#FEF9C3", border: "#CA8A04", color: "#713F12" },
  installment: { background: "#E0F2FE", border: "#0369A1", color: "#0C4A6E" },
  sold: { background: "#DCFCE7", border: "#15803D", color: "#14532D" },
};

export const AVAILABLE_MARKER = "#0F766E";

export function unitRoomsLabel(unit: Pick<Unit, "category" | "rooms">): string {
  if (unit.category === "commercial") return "Коммерция";
  if (unit.category === "parking") return "Паркинг";
  if (unit.category === "storage") return "Кладовая";
  if (unit.category === "penthouse") return `${unit.rooms} ком.`;
  if (unit.rooms > 0) return `${unit.rooms} ком.`;
  return "—";
}
