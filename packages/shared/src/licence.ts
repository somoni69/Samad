import { CRM_MODULES, MODULES, type ModuleDef } from "./modules";

/**
 * Samad is sold per package: a customer company gets a set of packages and a number of seats.
 * A package is one entry of the left rail; «Главная», «Справочники» and «Система» come with every licence,
 * because nothing works without projects, staff, accounts and users.
 * The licence belongs to the vendor: the customer sees it but never writes it (it is set in the admin panel).
 *
 * There is no subscription: a company pays once and keeps the licence for good. Until it pays it works on a trial
 * that ends on `paidUntil`. After the payment Samad takes the customer's change requests for EDITS_DAYS days.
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
  /** Last day of the trial, `YYYY-MM-DD`, inclusive; null means no end date. After it nobody of the company signs in. Ignored once paid. */
  paidUntil: string | null;
  /** Day of the one-time payment, `YYYY-MM-DD`; null while unpaid. A paid licence never ends. */
  paidAt: string | null;
}

/** A company with no licence record (registered before licences existed) keeps everything, without a limit. */
export const UNRESTRICTED_LICENCE: Licence = { packages: [...PACKAGE_IDS], seatLimit: null, paidUntil: null, paidAt: null };

/** Days after the payment during which Samad takes the customer's change requests. */
export const EDITS_DAYS = 30;

/** Length of the trial a self-registered company gets, and how early the customer is warned about the end. */
export const TRIAL_DAYS = 14;
export const LICENCE_WARN_DAYS = 7;

/** Licence days are counted in Dushanbe time (UTC+5, no daylight saving), wherever the server runs. */
const LICENCE_UTC_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

function dayNumber(day: string): number | null {
  const match = ISO_DAY.exec(day);
  if (!match) return null;
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  // Date.UTC rolls 2026-02-31 over to March: such a string is not a day.
  return new Date(ms).toISOString().slice(0, 10) === day ? ms / DAY_MS : null;
}

/** Today's date for licence purposes, `YYYY-MM-DD`. */
export function licenceToday(now: Date = new Date()): string {
  return new Date(now.getTime() + LICENCE_UTC_OFFSET_MS).toISOString().slice(0, 10);
}

export function addLicenceDays(day: string, days: number): string {
  const base = dayNumber(day) ?? dayNumber(licenceToday())!;
  return new Date((base + days) * DAY_MS).toISOString().slice(0, 10);
}

/** Same day of a later month, clamped to the month's end (31 Jan + 1 month = 28 Feb). */
export function addLicenceMonths(day: string, months: number): string {
  const match = (dayNumber(day) !== null ? ISO_DAY.exec(day) : null) ?? ISO_DAY.exec(licenceToday())!;
  const first = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1 + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(Number(match[3]), lastDay));
  return first.toISOString().slice(0, 10);
}

/** Whole days of the trial left after today: 0 on its last day, negative once over, null without an end date or once paid. */
export function licenceDaysLeft(licence: Partial<Pick<Licence, "paidUntil" | "paidAt">> | null | undefined, now: Date = new Date()): number | null {
  if (licence?.paidAt) return null;
  const until = licence?.paidUntil ? dayNumber(licence.paidUntil) : null;
  if (until === null) return null;
  return until - dayNumber(licenceToday(now))!;
}

export function licenceExpired(licence: Partial<Pick<Licence, "paidUntil" | "paidAt">> | null | undefined, now: Date = new Date()): boolean {
  const left = licenceDaysLeft(licence, now);
  return left !== null && left < 0;
}

/** What a company gets right after self-registration, until the vendor sets its real licence. */
export function trialLicence(now: Date = new Date()): Licence {
  return { packages: [...PACKAGE_IDS], seatLimit: 3, paidUntil: addLicenceDays(licenceToday(now), TRIAL_DAYS), paidAt: null };
}

/** Last day Samad takes change requests, `YYYY-MM-DD`: EDITS_DAYS after the payment. Null while unpaid. */
export function editsUntil(licence: Partial<Pick<Licence, "paidAt">> | null | undefined): string | null {
  return licence?.paidAt && dayNumber(licence.paidAt) !== null ? addLicenceDays(licence.paidAt, EDITS_DAYS) : null;
}

/** Whole days of the change-request window left after today: 0 on its last day, negative once closed, null while unpaid. */
export function editsDaysLeft(licence: Partial<Pick<Licence, "paidAt">> | null | undefined, now: Date = new Date()): number | null {
  const until = editsUntil(licence);
  return until === null ? null : dayNumber(until)! - dayNumber(licenceToday(now))!;
}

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

/** Cleans a licence read from storage or a request: known packages only, a whole non-negative seat count or null, a real calendar day or null. */
export function normalizeLicence(value: unknown): Licence {
  const raw = (value ?? {}) as { packages?: unknown; seatLimit?: unknown; paidUntil?: unknown; paidAt?: unknown };
  const packages = Array.isArray(raw.packages) ? PACKAGE_IDS.filter((id) => (raw.packages as unknown[]).includes(id)) : [...PACKAGE_IDS];
  const seats = raw.seatLimit;
  const seatLimit = typeof seats === "number" && Number.isFinite(seats) && seats >= 0 ? Math.floor(seats) : null;
  const paidAt = typeof raw.paidAt === "string" && dayNumber(raw.paidAt) !== null ? raw.paidAt : null;
  // A paid licence has no end date: a trial date left over from before the payment means nothing.
  const paidUntil = !paidAt && typeof raw.paidUntil === "string" && dayNumber(raw.paidUntil) !== null ? raw.paidUntil : null;
  return { packages, seatLimit, paidUntil, paidAt };
}
