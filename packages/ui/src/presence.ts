"use client";

import { useEffect, useState } from "react";

/**
 * Держит элемент в разметке ещё `exitMs` после закрытия, чтобы он успел уйти анимацией (`data-state="closed"`),
 * а не исчезал на полкадре. Открытие не ждёт: при `open === true` результат истинен в том же рендере.
 * При prefers-reduced-motion анимаций нет, поэтому элемент убирается сразу.
 */
export function usePresence(open: boolean, exitMs: number) {
  const [lingering, setLingering] = useState(open);

  useEffect(() => {
    if (open) {
      setLingering(true);
      return;
    }
    const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : exitMs;
    const timer = window.setTimeout(() => setLingering(false), delay);
    return () => window.clearTimeout(timer);
  }, [open, exitMs]);

  return open || lingering;
}
