"use client";

import { useEffect, type ReactNode } from "react";
import { Button } from "./button";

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
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="wedom-modal fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#111315]/40 px-4 py-10" role="presentation" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="wedom-dialog w-full max-w-xl border border-line bg-surface"
        style={{ borderRadius: 6, boxShadow: "0 12px 32px rgba(17, 19, 21, 0.14)" }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
          <Button variant="ghost" onClick={onClose} aria-label="Закрыть">
            Закрыть
          </Button>
        </div>
        <div className="px-5 py-5">{children}</div>
        {footer ? <div className="flex justify-end gap-2 border-t border-line bg-canvas px-5 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}
