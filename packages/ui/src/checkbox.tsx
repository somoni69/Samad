"use client";

import { cn } from "./cn";
import type { InputHTMLAttributes, ReactNode } from "react";

type ToggleProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "checked" | "onChange" | "className"> & {
  checked: boolean;
  onChange?: (checked: boolean) => void;
  /** Подпись у контрола; без неё нужен `aria-label`, иначе переключатель нечем озвучить. */
  label?: ReactNode;
  className?: string;
};

const wrap = "inline-flex min-w-0 cursor-pointer items-center gap-2";
/** Область нажатия расширяется padding'ом и возвращается на место отрицательным margin'ом: размер строки не меняется. */
const hitArea = "inline-flex shrink-0 items-center justify-center p-2.5 -m-2.5 md:p-1.5 md:-m-1.5";
const labelText = "text-[13px] leading-5 text-ink";
const motion =
  "transition-[background-color,border-color,box-shadow,transform] duration-[var(--motion-fast,120ms)] ease-[var(--ease-out,cubic-bezier(0.23,1,0.32,1))]";

/**
 * Галочка и ручка позиционируются относительно самого контрола (внутренний `relative`), а не области нажатия:
 * иначе на телефоне padding сдвигает их на свою ширину. Отметка — сосед input, поэтому ловит `peer-checked`.
 */
export function Checkbox({ checked, onChange, disabled, label, className, ...rest }: ToggleProps) {
  return (
    <label className={cn(wrap, disabled && "cursor-not-allowed", className)}>
      <span className={hitArea}>
        <span className="relative inline-flex">
          <input
            type="checkbox"
            checked={checked}
            disabled={disabled}
            onChange={(event) => onChange?.(event.target.checked)}
            className={cn(
              "peer relative m-0 h-[18px] w-[18px] shrink-0 appearance-none border border-strong bg-surface outline-none",
              motion,
              "checked:border-navy checked:bg-navy enabled:hover:border-navy enabled:active:scale-95",
              "focus-visible:shadow-[0_0_0_3px_var(--color-tint-line)] disabled:cursor-not-allowed disabled:border-line disabled:bg-canvas disabled:opacity-60",
            )}
            style={{ borderRadius: 5 }}
            {...rest}
          />
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={3.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
            className={cn(
              "pointer-events-none absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 scale-75 text-white",
              "opacity-0 peer-checked:scale-100 peer-checked:opacity-100",
              motion,
            )}
          >
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
      </span>
      {label ? <span className={cn(labelText, disabled && "text-muted")}>{label}</span> : null}
    </label>
  );
}

/** Переключатель состояния вместо кнопок «Включить/Выключить»: состояние читается без подписи. */
export function Switch({ checked, onChange, disabled, label, className, ...rest }: ToggleProps) {
  return (
    <label className={cn(wrap, disabled && "cursor-not-allowed", className)}>
      <span className={hitArea}>
        <span className="relative inline-flex">
          <input
            type="checkbox"
            role="switch"
            aria-checked={checked}
            checked={checked}
            disabled={disabled}
            onChange={(event) => onChange?.(event.target.checked)}
            className={cn(
              "peer relative m-0 h-[22px] w-[38px] shrink-0 appearance-none border border-strong bg-surface outline-none",
              motion,
              "checked:border-navy checked:bg-navy enabled:hover:border-strong",
              "focus-visible:shadow-[0_0_0_3px_var(--color-tint-line)] disabled:cursor-not-allowed disabled:border-line disabled:bg-subtle disabled:opacity-70",
            )}
            style={{ borderRadius: 999 }}
            {...rest}
          />
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute left-[3px] top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-surface shadow-[0_1px_2px_rgba(11,13,18,0.25)]",
              "transition-transform duration-[var(--motion-normal,180ms)] ease-[var(--ease-out,cubic-bezier(0.23,1,0.32,1))] peer-checked:translate-x-4",
              disabled && "opacity-70",
            )}
          />
        </span>
      </span>
      {label ? <span className={cn(labelText, disabled && "text-muted")}>{label}</span> : null}
    </label>
  );
}
