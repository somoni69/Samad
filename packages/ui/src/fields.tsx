import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "./cn";
import { Select, type SelectProps } from "./select";

const control =
  "min-w-0 w-full border border-line bg-surface pl-2.5 pr-2 text-[13px] leading-5 text-ink outline-none transition-[border-color,background-color,color] duration-[var(--motion-fast,120ms)] ease-[var(--ease-out,cubic-bezier(0.23,1,0.32,1))] placeholder:text-muted enabled:[&:read-write]:hover:border-strong focus:border-navy focus:ring-[3px] focus:ring-tint-line enabled:read-only:bg-canvas enabled:read-only:text-secondary disabled:cursor-not-allowed disabled:border-line disabled:bg-canvas disabled:text-muted disabled:opacity-100 disabled:transition-none";
const fieldLabel = "flex min-w-0 flex-col gap-1.5 text-[12px] leading-4 text-secondary";

export function TextField({
  label,
  hint,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }) {
  return (
    <label className={cn(fieldLabel, className)}>
      {label ? <span className="font-medium">{label}</span> : null}
      <input {...props} className={cn(control, "h-11 md:h-8", props.type === "date" && "num")} style={{ borderRadius: 6 }} />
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
      <textarea {...props} className={cn(control, "min-h-20 resize-y py-2")} style={{ borderRadius: 6 }} />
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
