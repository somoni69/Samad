/**
 * Business time is Dushanbe time, whatever zone the server runs in: the cloud hosts run in UTC, five hours behind,
 * and a payment taken at 03:00 in Dushanbe belongs to that day, not the day before. `BUSINESS_TZ` overrides it.
 */
const BUSINESS_TZ = process.env.BUSINESS_TZ?.trim() || "Asia/Dushanbe";

const FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** `YYYY-MM-DDTHH:mm:ss` of the given instant in business time. */
export function businessStamp(date: Date): string {
  const parts: Record<string, string> = {};
  for (const part of FORMAT.formatToParts(date)) parts[part.type] = part.value;
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
}

/** Server-side business date: real tenant documents are dated by the calendar, never by a frozen date. */
export function todayIso(): string {
  return businessStamp(new Date()).slice(0, 10);
}

/** The business date a day ahead: the margin for a client clock that runs ahead of Dushanbe. */
export function tomorrowIso(): string {
  return businessStamp(new Date(Date.now() + 24 * 60 * 60 * 1000)).slice(0, 10);
}

/** A posted document records what already happened: a date more than a day ahead (time zones) is a typo, not a plan. */
export function isFutureDate(date: string): boolean {
  return date.slice(0, 10) > tomorrowIso();
}

export function nowStamp(): string {
  return businessStamp(new Date());
}
