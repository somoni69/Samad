import { CRM_MODULES, MODULES, type ModuleDef } from "./modules";

/**
 * Samad is sold per package: a customer company gets a set of packages and a number of seats.
 * A package is one entry of the left rail; «Главная», «Справочники» and «Система» come with every licence,
 * because nothing works without projects, staff, accounts and users.
 * The licence belongs to the vendor: the customer sees it but never writes it (it is set in the admin panel).
 */
export type PackageId = "sales" | "warehouse" | "construction" | "finance";

export const PACKAGES: { id: PackageId; title: string; summary: string }[] = [
  { id: "sales", title: "Продажи", summary: "Лиды, клиенты, договоры и платежи, шахматка, кабинет покупателя" },
  { id: "warehouse", title: "Склад", summary: "Остатки, заявки на склад, накладные поставщиков" },
  { id: "construction", title: "Стройка", summary: "График стройки по блокам" },
  { id: "finance", title: "Финансы", summary: "Касса, ведомость, приходы и расходы, долги, квартплата, отчёты" },
];

export const PACKAGE_IDS: PackageId[] = PACKAGES.map((item) => item.id);

/** Groups of the left rail that are part of every licence. */
export const BASE_GROUPS: ModuleDef["group"][] = ["general", "directories", "system"];

export interface Licence {
  packages: PackageId[];
  /** Active user accounts the company may have; null means no limit. */
  seatLimit: number | null;
}

/** A company with no licence record (registered before licences existed) keeps everything, without a limit. */
export const UNRESTRICTED_LICENCE: Licence = { packages: [...PACKAGE_IDS], seatLimit: null };

/** What a company gets right after self-registration, until the vendor sets its real licence. */
export const TRIAL_LICENCE: Licence = { packages: [...PACKAGE_IDS], seatLimit: 3 };

const ALL_MODULES = [...MODULES, ...CRM_MODULES];

/** The package a module belongs to, or null for the base part that every licence includes. */
export function packageOf(moduleKey: string): PackageId | null {
  // The 3D map has no entry of its own: it is part of the chessboard.
  const key = moduleKey === "twin" ? "chess" : moduleKey;
  const group = ALL_MODULES.find((item) => item.key === key)?.group;
  if (!group || BASE_GROUPS.includes(group)) return null;
  return group as PackageId;
}

export function moduleLicensed(licence: Licence | null | undefined, moduleKey: string): boolean {
  const pkg = packageOf(moduleKey);
  if (!pkg) return true;
  return (licence ?? UNRESTRICTED_LICENCE).packages.includes(pkg);
}

/** Cleans a licence read from storage or a request: known packages only, a whole non-negative seat count or null. */
export function normalizeLicence(value: unknown): Licence {
  const raw = (value ?? {}) as { packages?: unknown; seatLimit?: unknown };
  const packages = Array.isArray(raw.packages) ? PACKAGE_IDS.filter((id) => (raw.packages as unknown[]).includes(id)) : [...PACKAGE_IDS];
  const seats = raw.seatLimit;
  const seatLimit = typeof seats === "number" && Number.isFinite(seats) && seats >= 0 ? Math.floor(seats) : null;
  return { packages, seatLimit };
}
