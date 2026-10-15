import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "./cn";

const control =
  "h-8 w-full border border-line bg-surface px-2 text-[13px] text-ink outline-none placeholder:text-muted focus:border-strong";

export function TextField({
  label,
  hint,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1 text-[12px] text-secondary", className)}>
      {label ? <span>{label}</span> : null}
      <input {...props} className={control} style={{ borderRadius: 6 }} />
      {hint ? <span className="text-muted">{hint}</span> : null}
    </label>
  );
}

export function NumberField(props: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return <TextField {...props} inputMode="decimal" className={cn("num", props.className)} />;
}

export function TextArea({
  label,
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className={cn("flex flex-col gap-1 text-[12px] text-secondary", className)}>
      {label ? <span>{label}</span> : null}
      <textarea {...props} className="min-h-20 w-full border border-line bg-surface px-2 py-1.5 text-[13px] text-ink outline-none focus:border-strong" style={{ borderRadius: 6 }} />
    </label>
  );
}

export function SelectField({
  label,
  children,
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label?: string; children: ReactNode }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1 text-[12px] text-secondary", className)}>
      {label ? <span>{label}</span> : null}
      <select {...props} className={cn(control, "pr-6")} style={{ borderRadius: 6 }}>
        {children}
      </select>
    </label>
  );
}
