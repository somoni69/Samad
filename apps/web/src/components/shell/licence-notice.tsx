"use client";

import { formatDate, LICENCE_WARN_DAYS, licenceDaysLeft } from "@wedom/shared";
import { cn } from "@wedom/ui";
import { useLicence } from "@/lib/licence";

function daysWord(count: number): string {
  const tens = count % 100;
  const ones = count % 10;
  if (tens >= 11 && tens <= 14) return "дней";
  if (ones === 1) return "день";
  if (ones >= 2 && ones <= 4) return "дня";
  return "дней";
}

/** When the trial ends, in words: «сегодня последний день», «завтра», «через 5 дней». */
export function licenceEndsText(daysLeft: number): string {
  if (daysLeft <= 0) return "сегодня последний день";
  if (daysLeft === 1) return "заканчивается завтра";
  return `заканчивается через ${daysLeft} ${daysWord(daysLeft)}`;
}

/**
 * A line above every CRM screen during the last LICENCE_WARN_DAYS days of an unpaid trial, so the company
 * learns about the end before the server closes the door. A paid licence never ends and shows nothing.
 */
export function LicenceNotice() {
  const { licence } = useLicence();
  const daysLeft = licenceDaysLeft(licence);
  if (!licence?.paidUntil || daysLeft === null || daysLeft < 0 || daysLeft > LICENCE_WARN_DAYS) return null;
  const urgent = daysLeft <= 1;
  return (
    <p
      role="status"
      className={cn(
        "mb-4 rounded-ctl border px-3 py-2 text-[13px] leading-5",
        urgent ? "border-bad bg-bad-bg text-bad-ink" : "border-line bg-surface text-ink",
      )}
    >
      Пробный доступ к Samad до <span className="num">{formatDate(licence.paidUntil)}</span>: {licenceEndsText(daysLeft)}. После этой даты вход для
      сотрудников закроется. Чтобы оплатить лицензию, свяжитесь с Samad.
    </p>
  );
}
