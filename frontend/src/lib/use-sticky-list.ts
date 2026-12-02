"use client";

import { useEffect, useState } from "react";

/**
 * Список выбранных id, переживающий перезагрузку страницы (свёрнутые колонки досок).
 * Читается после монтирования, а не в useState: страницы собираются статически, и раннее
 * чтение localStorage разошлось бы с отрендеренным HTML.
 */
export function useStickyList<T extends string>(key: string, fallback: T[]) {
  const [ids, setIds] = useState<T[]>(fallback);

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
      if (Array.isArray(saved)) setIds(saved.filter((id): id is T => typeof id === "string"));
    } catch {
      /* storage is optional */
    }
  }, [key]);

  function toggle(id: T) {
    setIds((list) => {
      const next = list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* storage is optional */
      }
      return next;
    });
  }

  return [ids, toggle] as const;
}
