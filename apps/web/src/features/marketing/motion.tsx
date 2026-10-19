"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Движение лендинга: два примитива.
 *
 * Reveal — появление блока при скролле. Если браузер умеет scroll-driven
 * animations (animation-timeline: view()), всю работу делает CSS на композиторе;
 * иначе включается IntersectionObserver и ставит data-shown. Сдвиг между
 * сиблингами — переменная --rv: в CSS она сдвигает и transition-delay, и диапазон
 * timeline, поэтому ступенька одинакова в обоих режимах.
 *
 * Counter — число «набегает» от нуля при первом попадании в экран. Значения
 * настоящие, из демо-стенда; при reduced-motion показывается сразу.
 */

function supportsViewTimeline() {
  return typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("animation-timeline: view()");
}

export function Reveal({
  children,
  index = 0,
  className = "",
  style,
}: {
  children: ReactNode;
  index?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (supportsViewTimeline()) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      node.setAttribute("data-shown", "true");
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute("data-shown", "true");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`wedom-reveal ${className}`} style={{ ...style, "--rv": index } as CSSProperties}>
      {children}
    </div>
  );
}

export function Counter({ value, duration = 700 }: { value: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(value);

  // Разметка несёт конечное значение (SEO и работа без JS); до первой отрисовки
  // сбрасываем в ноль — счёт начинается, когда цифра попадает в экран.
  useIsoLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setDisplay(0);
  }, []);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(value);
      return;
    }
    let raf = 0;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        const start = performance.now();
        const ease = (t: number) => 1 - Math.pow(1 - t, 3);
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / duration);
          setDisplay(Math.round(ease(t) * value));
          if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, duration]);

  return <span ref={ref}>{new Intl.NumberFormat("ru-RU").format(display)}</span>;
}
