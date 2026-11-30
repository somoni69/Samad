"use client";

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

// Чуть длиннее самой анимации ухода (180 мс в globals.css): лист снимается, когда уже невидим.
const CLOSE_MS = 190;
const modalStack: { dialog: HTMLDivElement; trigger: HTMLElement | null }[] = [];
let unlockBody: (() => void) | undefined;

function focusableElements(dialog: HTMLDivElement) {
  return Array.from(
    dialog.querySelectorAll<HTMLElement>(
      'a[href], area[href], button, input, select, textarea, iframe, summary, [tabindex], [contenteditable="true"], audio[controls], video[controls]',
    ),
  )
    .filter(
      (element) =>
        element.tabIndex >= 0 &&
        !element.matches(":disabled") &&
        !element.closest('[hidden], [inert], [aria-hidden="true"]') &&
        element.getClientRects().length > 0 &&
        getComputedStyle(element).visibility === "visible",
    )
    .sort((a, b) => (a.tabIndex || Number.MAX_SAFE_INTEGER) - (b.tabIndex || Number.MAX_SAFE_INTEGER));
}

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const titleId = useId();
  const [present, setPresent] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const latest = useRef({ open, onClose });

  useLayoutEffect(() => {
    latest.current = { open, onClose };
  }, [open, onClose]);

  useLayoutEffect(() => {
    if (open) {
      if (!present) {
        // Capture before mounting the portal: a child's autoFocus may move focus during commit.
        triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setPresent(true);
      }
      return;
    }
    if (!present) return;
    const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : CLOSE_MS;
    const timer = window.setTimeout(() => setPresent(false), delay);
    return () => window.clearTimeout(timer);
  }, [open, present]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!present || !dialog) return;

    if (modalStack.length === 0) {
      // Блокировка на <html>: в рабочей зоне у него overflow-y: scroll, и overflow на <body> до окна просмотра уже не доходит.
      const root = document.documentElement;
      const body = document.body;
      const overflow = root.style.overflow;
      const paddingRight = body.style.paddingRight;
      const scrollbar = Math.max(0, window.innerWidth - root.clientWidth);
      const padding = parseFloat(getComputedStyle(body).paddingRight) || 0;
      root.style.overflow = "hidden";
      if (scrollbar > 0) body.style.paddingRight = `${padding + scrollbar}px`;
      unlockBody = () => {
        root.style.overflow = overflow;
        body.style.paddingRight = paddingRight;
      };
    }

    const entry = { dialog, trigger: triggerRef.current };
    modalStack.push(entry);
    if (!dialog.contains(document.activeElement)) {
      const autofocus = dialog.querySelector<HTMLElement>("[autofocus], [data-autofocus]");
      // Без явной пометки фокус идёт в первое поле формы, чтобы можно было сразу печатать. На телефоне (нет мыши) его
      // не двигаем: иначе при каждом открытии формы выскакивает клавиатура и закрывает половину экрана.
      const firstField =
        !autofocus && window.matchMedia("(pointer: fine)").matches
          ? dialog.querySelector<HTMLElement>(
              'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="date"]):not([type="month"]):not([type="time"]):not(:disabled):not([readonly]), textarea:not(:disabled):not([readonly]), [role="combobox"]:not(:disabled)',
            )
          : null;
      (autofocus ?? firstField ?? dialog).focus({ preventScroll: true });
      if (!dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || modalStack[modalStack.length - 1] !== entry) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (latest.current.open) latest.current.onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const elements = focusableElements(dialog);
      const first = elements[0];
      const last = elements[elements.length - 1];
      const active = document.activeElement;
      if (!first || !last) {
        event.preventDefault();
        dialog.focus({ preventScroll: true });
      } else if (!elements.includes(active as HTMLElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    // Bubble after React handlers so the portaled Select can consume Escape first.
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      const index = modalStack.indexOf(entry);
      const wasTop = index === modalStack.length - 1;
      if (index !== -1) modalStack.splice(index, 1);
      // Preserve the original return target if a parent disappears before its child.
      for (const modal of modalStack) {
        if (modal.trigger && dialog.contains(modal.trigger)) modal.trigger = entry.trigger;
      }
      if (modalStack.length === 0) {
        unlockBody?.();
        unlockBody = undefined;
      }
      if (wasTop) {
        const next = modalStack[modalStack.length - 1];
        const trigger = entry.trigger;
        if (trigger?.isConnected && (!next || next.dialog.contains(trigger))) {
          trigger.focus({ preventScroll: true });
        } else {
          next?.dialog.focus({ preventScroll: true });
        }
      }
    };
  }, [present]);

  if (!present) return null;
  return createPortal(
    <div
      className="wedom-modal fixed inset-0 z-50 flex items-start justify-center overflow-hidden bg-scrim sm:px-6 sm:py-8"
      data-state={open ? "open" : "closed"}
      role="presentation"
      onPointerDown={(event) => {
        if (
          event.target === event.currentTarget &&
          event.button === 0 &&
          modalStack[modalStack.length - 1]?.dialog === dialogRef.current &&
          open
        ) onClose();
      }}
      onClick={(event) => event.stopPropagation()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="wedom-dialog flex h-full max-h-screen w-full max-w-xl flex-col overflow-hidden bg-surface outline-none supports-[height:100dvh]:h-[100dvh] supports-[height:100dvh]:max-h-[100dvh] sm:h-auto sm:border sm:border-line sm:supports-[height:100dvh]:h-auto sm:max-h-[calc(100vh-4rem)] sm:supports-[height:100dvh]:max-h-[calc(100dvh-4rem)]"
        style={{ borderRadius: "var(--radius-panel, 2px)", boxShadow: "var(--shadow-popover, 0 16px 40px -18px oklch(0.23 0.01 70 / 0.35))" }}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-2 sm:px-5">
          <h2 id={titleId} className="min-w-0 break-words text-[16px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="wedom-btn -mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-ctl text-secondary hover:bg-canvas hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-surface px-4 py-5 sm:px-5">{children}</div>
        {footer ? <div className="wedom-dialog-foot flex max-h-[40vh] shrink-0 flex-wrap items-center justify-end gap-2 overflow-y-auto border-t border-line bg-canvas px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-5 sm:pb-3">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}
