export function addMonths(iso: string, months: number): string {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  // A schedule starting on the 31st must stay in its month instead of rolling into the next one.
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, "0");
  const d = String(target.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(fromIso.slice(0, 10));
  const to = Date.parse(toIso.slice(0, 10));
  return Math.round((to - from) / 86_400_000);
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

/** Periods are said as «окт 2026», never as «2026-10»: one list for every screen and for the palette. */
export const PERIOD_MONTHS = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"] as const;

export function periodLabel(period: string): string {
  const [year, month] = period.split("-");
  const name = PERIOD_MONTHS[Number(month) - 1];
  if (!year || !name) return period;
  return `${name} ${year}`;
}

/**
 * A monthly accrual (payroll, utilities) is for a real month that has already begun: «2062-11» is a typo, not a plan.
 * `what` names the accrual in the accusative: «зарплату», «квартплату».
 */
export function accrualPeriodProblem(period: string, today: string, what: string): string | null {
  const text = period.trim();
  if (!/^\d{4}-\d{2}$/.test(text)) return "Укажите месяц";
  const month = Number(text.slice(5, 7));
  if (month < 1 || month > 12) return "Такого месяца нет";
  if (text > today.slice(0, 7)) return `Месяц ${periodLabel(text)} ещё не начался: ${what} начисляют за текущий или прошедший месяц`;
  return null;
}

/** Due date used when a task is dropped into a bucket of the deadline board. */
/** Сколько дней осталось до воскресенья этой недели (неделя — с понедельника по воскресенье). */
function daysLeftInWeek(today: string): number {
  const weekday = (new Date(`${today.slice(0, 10)}T00:00:00Z`).getUTCDay() + 6) % 7; // пн = 0 … вс = 6
  return 6 - weekday;
}

export function bucketDueDate(today: string, bucket: "overdue" | "today" | "tomorrow" | "week" | "next_week" | "later"): string {
  const left = daysLeftInWeek(today);
  const days = {
    overdue: -1,
    today: 0,
    tomorrow: 1,
    // Внутри этой недели; в субботу и воскресенье от неё остаются только «сегодня» и «завтра».
    week: Math.min(3, left),
    // Вторник следующей недели.
    next_week: left + 2,
    later: 21,
  }[bucket];
  return shiftDays(today, days);
}

/** Effective board column on a given day: a task saved as «today» yesterday is overdue today. Weeks are calendar weeks. */
export function taskBucketForDate(today: string, dueDate: string): "overdue" | "today" | "tomorrow" | "week" | "next_week" | "later" {
  const days = daysBetween(today, dueDate);
  const left = daysLeftInWeek(today);
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days <= left) return "week";
  if (days <= left + 7) return "next_week";
  return "later";
}

export function shiftDays(iso: string, days: number): string {
  const date = new Date(Date.parse(iso.slice(0, 10)) + days * 86_400_000);
  return date.toISOString().slice(0, 10);
}
