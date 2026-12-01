import type { Role } from "./types";

export interface ModuleDef {
  key: string;
  title: string;
  href: string;
  group: "general" | "sales" | "warehouse" | "construction" | "finance" | "directories" | "system";
  toggleable: boolean;
  /**
   * The module key whose rights govern this screen. Defaults to `key`.
   * A CRM-only screen may reuse the rights of an existing module: the audit log lives under
   * "reports", the company card and the session list under "users" (director only).
   */
  permissionKey?: string;
}

export const MODULES: ModuleDef[] = [
  { key: "notifications", title: "Уведомления", href: "/crm/notifications", group: "general", toggleable: false },
  { key: "today", title: "Дела на сегодня", href: "/crm/today", group: "general", toggleable: true },
  { key: "leads", title: "Лиды", href: "/crm/leads", group: "sales", toggleable: true },
  { key: "clients", title: "Клиенты", href: "/crm/clients", group: "sales", toggleable: true },
  { key: "income", title: "Платежи", href: "/crm/income", group: "sales", toggleable: true },
  { key: "contracts", title: "Договоры", href: "/crm/contracts", group: "sales", toggleable: true },
  { key: "chess", title: "Шахматка и фасад", href: "/crm/chess", group: "sales", toggleable: true },
  { key: "client-portal", title: "Кабинет клиента", href: "/crm/client-portal", group: "sales", toggleable: true },
  { key: "warehouse", title: "Склад", href: "/crm/warehouse", group: "warehouse", toggleable: true },
  { key: "requisitions", title: "Заявки на склад", href: "/crm/requisitions", group: "warehouse", toggleable: true },
  { key: "invoices", title: "Накладные", href: "/crm/invoices", group: "warehouse", toggleable: true },
  { key: "schedule", title: "График стройки", href: "/crm/schedule", group: "construction", toggleable: true },
  { key: "cashbox", title: "Касса", href: "/crm/cashbox", group: "finance", toggleable: true },
  { key: "payroll", title: "Ведомость", href: "/crm/payroll", group: "finance", toggleable: true },
  { key: "receipts", title: "Приходы", href: "/crm/receipts", group: "finance", toggleable: true },
  { key: "expenses", title: "Расходы", href: "/crm/expenses", group: "finance", toggleable: true },
  { key: "assets", title: "Имущество", href: "/crm/assets", group: "finance", toggleable: true },
  { key: "payables", title: "Кредиторка", href: "/crm/payables", group: "finance", toggleable: true },
  { key: "debts", title: "Дебиторка", href: "/crm/debts", group: "finance", toggleable: true },
  { key: "housing", title: "Квартплата", href: "/crm/housing", group: "finance", toggleable: true },
  { key: "reports", title: "Аналитика и отчёты", href: "/crm/reports", group: "finance", toggleable: true },
  { key: "projects", title: "Проекты", href: "/crm/projects", group: "directories", toggleable: true },
  { key: "employees", title: "Сотрудники", href: "/crm/employees", group: "directories", toggleable: true },
  { key: "counterparties", title: "Контрагенты", href: "/crm/counterparties", group: "directories", toggleable: true },
  { key: "accounts", title: "Счета", href: "/crm/accounts", group: "directories", toggleable: true },
  { key: "categories", title: "Категории", href: "/crm/categories", group: "directories", toggleable: true },
  { key: "users", title: "Пользователи и роли", href: "/crm/users", group: "directories", toggleable: true },
  { key: "exchangerates", title: "Курс валют", href: "/crm/exchangerates", group: "directories", toggleable: true },
  { key: "sms", title: "SMS шаблоны", href: "/crm/sms", group: "directories", toggleable: true },
  { key: "modules", title: "Центр модулей", href: "/crm/modules", group: "system", toggleable: false },
  { key: "rules", title: "Правила", href: "/crm/rules", group: "system", toggleable: false },
  { key: "assistant", title: "Помощник", href: "/crm/assistant", group: "system", toggleable: false },
];

/**
 * Screens that exist only in the live CRM. The demo area (/app) keeps its own set, so a
 * company-only tool never appears in the demo menu.
 */
export const CRM_MODULES: ModuleDef[] = [
  { key: "audit", title: "Журнал действий", href: "/crm/audit", group: "system", toggleable: false, permissionKey: "reports" },
  { key: "company", title: "Компания", href: "/crm/company", group: "system", toggleable: false, permissionKey: "users" },
  { key: "sessions", title: "Активные сессии", href: "/crm/sessions", group: "system", toggleable: false, permissionKey: "users" },
];

export const NAV_GROUPS: { id: ModuleDef["group"]; title: string }[] = [
  { id: "general", title: "Общее" },
  { id: "sales", title: "Отдел продаж" },
  { id: "warehouse", title: "Склад и снабжение" },
  { id: "construction", title: "Стройка" },
  { id: "finance", title: "Финансы" },
  { id: "directories", title: "Справочники" },
  { id: "system", title: "Система" },
];

const LIMITED: Record<Exclude<Role, "director">, string[]> = {
  accountant: [
    "today", "notifications", "income", "contracts", "cashbox", "payroll", "receipts", "expenses",
    "assets", "payables", "debts", "reports", "accounts", "categories", "exchangerates", "projects",
    "counterparties", "clients", "housing",
  ],
  cashier: ["today", "notifications", "income", "cashbox", "receipts", "expenses", "accounts"],
  sales_head: ["today", "notifications", "leads", "clients", "income", "contracts", "chess", "client-portal", "reports", "projects"],
  sales_manager: ["today", "notifications", "leads", "clients", "income", "contracts", "chess", "client-portal"],
  supply: ["today", "notifications", "warehouse", "requisitions", "invoices", "counterparties", "payables", "projects"],
  storekeeper: ["today", "notifications", "warehouse", "requisitions", "invoices"],
  foreman: ["today", "notifications", "schedule", "requisitions", "projects", "warehouse", "today"],
  housing: ["today", "notifications", "housing", "clients", "projects"],
};

export const ROLE_LABEL: Record<Role, string> = {
  director: "Директор",
  accountant: "Главный бухгалтер",
  cashier: "Кассир",
  sales_head: "Руководитель отдела продаж",
  sales_manager: "Менеджер продаж",
  supply: "Снабженец",
  storekeeper: "Кладовщик",
  foreman: "Прораб",
  housing: "Управляющий ЖКХ",
};

export function canSee(role: Role, key: string): boolean {
  if (key === "modules" || key === "rules" || key === "users") return role === "director";
  if (role === "director") return true;
  return LIMITED[role].includes(key);
}

export function moduleByKey(key: string): ModuleDef | undefined {
  return MODULES.find((item) => item.key === key);
}
