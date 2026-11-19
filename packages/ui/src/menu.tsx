"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "./cn";
import { usePresence } from "./presence";

export interface MenuItem {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  /** `danger` — красный текст для необратимых действий. */
  tone?: "default" | "danger";
}

const GAP = 4;
const ROW_ESTIMATE = 40;
// Уход списка (wedom-pop-out, 120 мс) плюс кадр запаса.
const CLOSE_MS = 130;

/**
 * Кнопка «Ещё» с коротким списком действий: на экране остаются одно-два главных действия,
 * остальное (печать, выгрузка, редкие операции) уходит под неё.
 * Список выводится поверх страницы, поэтому его не обрезают таблицы и панели с прокруткой.
 */
/** `icon` — компактный триггер: вместо подписи и стрелки только значок, подпись уходит в aria-label. */
export function ActionMenu({ label = "Ещё", items, className, icon }: { label?: string; items: MenuItem[]; className?: string; icon?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  // Закрытый список ещё CLOSE_MS остаётся в разметке и уходит анимацией; место при этом не сбрасываем.
  const present = usePresence(open, CLOSE_MS);

  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const height = items.length * ROW_ESTIMATE + 8;
    const fitsBelow = rect.bottom + GAP + height <= window.innerHeight;
    const right = Math.max(8, window.innerWidth - rect.right);
    setPlace(fitsBelow || rect.top < height ? { top: rect.bottom + GAP, right } : { bottom: window.innerHeight - rect.top + GAP, right });
  }, [open, items.length]);

  useEffect(() => {
    if (!open || !place) return;
    menuRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) close(false);
    };
    const onDismiss = () => close(false);
    document.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("resize", onDismiss);
    window.addEventListener("scroll", onDismiss, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("resize", onDismiss);
      window.removeEventListener("scroll", onDismiss, true);
    };
  }, [open, place, close]);

  function onMenuKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (event.key === "Tab") {
      close(false);
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const buttons = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
    if (!buttons.length) return;
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === "Home" ? 0
      : event.key === "End" ? buttons.length - 1
      : event.key === "ArrowDown" ? (index + 1) % buttons.length
      : (index - 1 + buttons.length) % buttons.length;
    buttons[next]?.focus({ preventScroll: true });
  }

  if (!items.length) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? close(false) : setOpen(true))}
        aria-label={icon ? label : undefined}
        title={icon ? label : undefined}
        className={icon ? className : cn(
          "inline-flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap border border-strong bg-surface px-3 text-[13px] font-medium leading-5 text-ink outline-none transition-[background-color,border-color] duration-[var(--motion-fast,120ms)] hover:border-field hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy md:h-9",
          className,
        )}
        style={icon ? undefined : { borderRadius: "var(--r-ctl)" }}
      >
        {icon ?? label}
        {icon ? null : <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-muted">
          <path d="m6 9 6 6 6-6" />
        </svg>}
      </button>
      {present && place
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label={label}
              inert={!open}
              data-state={open ? "open" : "closed"}
              data-side={place.bottom === undefined ? "bottom" : "top"}
              onKeyDown={onMenuKey}
              className="wedom-popover fixed z-[70] min-w-48 max-w-[calc(100vw-1rem)] border border-line bg-surface p-1 text-[13px]"
              style={{ ...place, borderRadius: "var(--radius-panel, 2px)", boxShadow: "var(--shadow-popover, 0 16px 40px -18px oklch(0.23 0.01 70 / 0.35))" }}
            >
              {items.map((item, index) => (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    close(true);
                    item.onSelect();
                  }}
                  className={cn(
                    "wedom-menu-item flex min-h-11 w-full items-center rounded-ctl px-3 text-left outline-none transition-colors duration-[var(--motion-fast,120ms)] hover:bg-canvas focus-visible:bg-tint disabled:pointer-events-none disabled:opacity-50 md:min-h-8",
                    item.tone === "danger" ? "text-bad-ink" : "text-ink",
                  )}
                  style={{ "--i": Math.min(index, 8) } as CSSProperties}
                >
                  {item.label}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
