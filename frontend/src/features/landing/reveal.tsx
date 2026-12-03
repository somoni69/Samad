"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Плавное появление блоков при прокрутке: элементы с `data-reveal` получают `data-shown`, когда входят в экран.
 * Скрытое состояние действует только под классом `lp-js`, который ставится здесь же: без JS всё видно сразу.
 * То, что уже на экране в момент загрузки, показывается сразу, чтобы ничего не мигало.
 * При «уменьшить движение» в системе всё показывается без анимации.
 */
export function RevealRoot() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".lp");
    if (!root) return;
    const items = [...root.querySelectorAll<HTMLElement>("[data-reveal]:not([data-shown])")];
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const show = (el: Element) => el.setAttribute("data-shown", "");

    if (calm || !("IntersectionObserver" in window)) {
      items.forEach(show);
      root.classList.add("lp-js");
      return;
    }
    const fold = window.innerHeight;
    const later = items.filter((el) => {
      const top = el.getBoundingClientRect().top;
      if (top < fold * 0.94) {
        show(el);
        return false;
      }
      return true;
    });
    root.classList.add("lp-js");

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          show(entry.target);
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.1 },
    );
    later.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [pathname]);

  return null;
}
