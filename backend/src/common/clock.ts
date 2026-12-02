/** Server-side business date: real tenant documents are dated by the calendar, never by a frozen date. */
export function todayIso(): string {
  const date = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The business date a day ahead: the margin for a server clock that runs behind Dushanbe. */
export function tomorrowIso(): string {
  const limit = new Date();
  limit.setDate(limit.getDate() + 1);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${limit.getFullYear()}-${pad(limit.getMonth() + 1)}-${pad(limit.getDate())}`;
}

/** A posted document records what already happened: a date more than a day ahead (time zones) is a typo, not a plan. */
export function isFutureDate(date: string): boolean {
  return date.slice(0, 10) > tomorrowIso();
}

export function nowStamp(): string {
  const date = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${todayIso()}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
