"use client";

import { Icon, type PhName } from "@/components/icons/icon";

/**
 * Иконка раздела: ключ модуля (или `hub-…` для семи входов слева) → иконка Phosphor.
 * Активный пункт рисуется duotone, остальные — обычной линией.
 */
const NAV_ICON: Record<string, PhName> = {
  "hub-general": "house",
  "hub-sales": "briefcase",
  "hub-warehouse": "package",
  "hub-construction": "crane",
  "hub-finance": "coins",
  "hub-directories": "book-bookmark",
  "hub-system": "gear-six",
  home: "house",
  notifications: "bell",
  today: "calendar-check",
  leads: "funnel",
  clients: "users-three",
  income: "hand-coins",
  contracts: "file-text",
  twin: "cube",
  chess: "grid-four",
  "client-portal": "user-circle",
  warehouse: "warehouse",
  requisitions: "clipboard-text",
  invoices: "receipt",
  schedule: "hard-hat",
  cashbox: "cash-register",
  payroll: "money",
  receipts: "hand-deposit",
  expenses: "hand-withdraw",
  assets: "armchair",
  payables: "arrow-circle-up-right",
  debts: "arrow-circle-down-left",
  housing: "house-line",
  reports: "chart-line-up",
  projects: "buildings",
  employees: "identification-card",
  counterparties: "address-book",
  accounts: "bank",
  categories: "tag",
  users: "user-gear",
  exchangerates: "currency-circle-dollar",
  sms: "chat-text",
  modules: "puzzle-piece",
  rules: "sliders-horizontal",
  assistant: "sparkle",
  audit: "clock-counter-clockwise",
  company: "building-office",
  sessions: "devices",
};

export function NavIcon({ name, size = 16, active = false }: { name: string; size?: number; active?: boolean }) {
  return <Icon name={NAV_ICON[name] ?? "house"} size={size} weight={active ? "duotone" : "regular"} />;
}
