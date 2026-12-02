"use client";

import { useEffect, useRef } from "react";

/**
 * Прокручивает элемент в зону видимости, когда `active` становится «истинным» (выбрана строка, открыта карточка).
 * Нужен там, где подробности лежат под таблицей, которая занимает весь экран: без прокрутки выбор строки выглядит
 * как «ничего не произошло». `nearest` двигает страницу только если элемент не виден целиком.
 */
export function useReveal<T extends HTMLElement>(active: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!active) return;
    const frame = requestAnimationFrame(() => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      ref.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
    });
    return () => cancelAnimationFrame(frame);
  }, [active]);
  return ref;
}
