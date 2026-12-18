import { phoneDigits } from "./money";

/**
 * A Tajik mobile number as one key: «992» and nine digits. A staff phone is the sign-in identity, so
 * «+992 90 123-45-67», «90 123 45 67» and «992901234567» must all be the same person. Null when the input
 * is not a Tajik number of the right length.
 */
export function phoneKey(raw: string): string | null {
  const digits = phoneDigits(raw);
  if (digits.length === 9) return `992${digits}`;
  if (digits.length === 12 && digits.startsWith("992")) return digits;
  return null;
}

/** «+992 90 123 45 67»: how a sign-in number is shown back to the person. */
export function formatPhoneKey(key: string): string {
  const d = key.slice(3);
  return `+992 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 7)} ${d.slice(7, 9)}`;
}

/** One key for comparing any two phone numbers: the Tajik form when it is one, otherwise the bare digits. */
export function phoneMatchKey(raw: string): string {
  return phoneKey(raw) ?? phoneDigits(raw);
}

/** Why a typed phone number cannot be a phone, or null. Foreign numbers are allowed: 9 to 15 digits. */
export function phoneProblem(raw: string): string | null {
  const text = raw.trim();
  if (!text) return "Укажите телефон";
  if (!/^[+\d\s()-]+$/.test(text)) return "Телефон: только цифры, пробелы, «+», «-» и скобки";
  const digits = phoneDigits(text).length;
  if (digits < 9 || digits > 15) return "В номере должно быть от 9 до 15 цифр";
  return null;
}

/** ИНН: пусто или от 9 до 12 цифр. */
export function innProblem(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  return /^\d{9,12}$/.test(text) ? null : "ИНН — от 9 до 12 цифр";
}

/** A calendar date `YYYY-MM-DD` that exists; empty is allowed when the field is optional. */
function isRealDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

/** A birth date: a real date, not in the future and not before 1900. */
export function birthDateProblem(raw: string, today: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  if (!isRealDate(text)) return "Дата рождения — в формате ДД.ММ.ГГГГ";
  if (text > today) return "Дата рождения не может быть в будущем";
  if (text < "1900-01-01") return "Проверьте год рождения";
  return null;
}

/** A passport issue date: a real date, not in the future. */
export function pastDateProblem(raw: string, today: string, label: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  if (!isRealDate(text)) return `${label} — в формате ДД.ММ.ГГГГ`;
  if (text > today) return `${label} не может быть в будущем`;
  return null;
}

/** A Tajik number is stored as «+992 90 123 45 67»; any other number is kept as typed. */
export function normalizePhone(raw: string): string {
  const key = phoneKey(raw);
  return key ? formatPhoneKey(key) : raw.trim();
}
