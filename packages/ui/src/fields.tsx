import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "./cn";
import { Select, type SelectProps } from "./select";

const control =
  "min-w-0 w-full border border-field bg-surface pl-2.5 pr-2 text-[13px] leading-5 text-ink outline-none transition-[border-color,background-color,color] duration-[var(--motion-fast,120ms)] ease-[var(--ease-out,cubic-bezier(0.23,1,0.32,1))] placeholder:text-muted enabled:[&:read-write]:hover:border-secondary focus:border-navy focus:ring-[3px] focus:ring-tint-line enabled:read-only:bg-canvas enabled:read-only:text-secondary disabled:cursor-not-allowed disabled:border-line disabled:bg-canvas disabled:text-muted disabled:opacity-100 disabled:transition-none";
const fieldLabel = "flex min-w-0 flex-col gap-1.5 text-[12px] leading-4 text-secondary";

/** Даты и месяцы набираются цифрами и стоят в столбцах таблиц — машинный начертание обязано. */
const isDateLike = (type?: string) => type === "date" || type === "month" || type === "time";

export function TextField({
  label,
  hint,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }) {
  return (
    <label className={cn(fieldLabel, className)}>
      {label ? <span className="font-medium">{label}</span> : null}
      <input
        {...props}
        className={cn(control, "h-11 md:h-9", isDateLike(props.type) && "wedom-date num")}
        style={{ borderRadius: "var(--r-ctl)" }}
      />
      {hint ? <span className="text-muted">{hint}</span> : null}
    </label>
  );
}

export function NumberField(props: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }) {
  return <TextField {...props} inputMode="decimal" className={cn("num", props.className)} />;
}

export function TextArea({
  label,
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className={cn(fieldLabel, className)}>
      {label ? <span className="font-medium">{label}</span> : null}
      <textarea {...props} className={cn(control, "min-h-20 resize-y py-2")} style={{ borderRadius: "var(--r-ctl)" }} />
    </label>
  );
}

export function SelectField({
  label,
  children,
  className,
  ...props
}: SelectProps & { label?: string }) {
  return (
    <label className={cn(fieldLabel, className)}>
      {label ? <span className="font-medium">{label}</span> : null}
      <Select {...props}>{children}</Select>
    </label>
  );
}

/**
 * Файл: нативная кнопка «Выбрать файл» живёт вне дизайн-системы, поэтому input скрыт, а виден обычный
 * контрол формы. С names под полем показывается список выбранного.
 */
export function FileField({
  label,
  hint,
  text = "Выбрать файл",
  names,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string; text?: string; names?: string[] }) {
  const chosen = (names ?? []).filter(Boolean);
  return (
    <label className={cn(fieldLabel, className)}>
      {label ? <span className="font-medium">{label}</span> : null}
      <input type="file" className="peer sr-only" {...props} />
      <span
        aria-hidden
        className={cn(
          "inline-flex h-11 min-w-0 max-w-full cursor-pointer items-center justify-center gap-2 border border-strong bg-surface px-3 text-[13px] font-medium leading-5 text-ink md:h-9",
          "transition-[background-color,border-color,box-shadow,transform] duration-[var(--motion-fast,120ms)] ease-[var(--ease-out,cubic-bezier(0.23,1,0.32,1))]",
          "hover:border-field hover:bg-canvas active:[transform:scale(0.98)]",
          "peer-focus-visible:border-navy peer-focus-visible:shadow-[0_0_0_3px_var(--color-tint-line)]",
          "peer-disabled:pointer-events-none peer-disabled:bg-canvas peer-disabled:text-muted peer-disabled:opacity-60",
        )}
        style={{ borderRadius: "var(--r-ctl)" }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted">
          <path d="M21.44 11.05l-8.49 8.49a5 5 0 01-7.07-7.07l8.49-8.49a3.5 3.5 0 014.95 4.95l-8.1 8.1a2 2 0 01-2.83-2.83l7.78-7.78" />
        </svg>
        <span className="truncate">{chosen.length ? chosen.join(", ") : text}</span>
      </span>
      {hint ? <span className="text-muted">{hint}</span> : null}
    </label>
  );
}
