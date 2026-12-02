"use client";

import { useId } from "react";
import { setThemeMode, useResolvedTheme } from "@/lib/theme";

type TransitionDocument = Document & {
  startViewTransition?: (update: () => void) => { ready: Promise<void>; finished: Promise<void> };
};

/**
 * Переключатель темы: солнце перетекает в месяц, новая тема раскрывается кругом от кнопки
 * (View Transitions API). Идея — «Theme Toggle» с 21st.dev; реализация своя, без зависимостей.
 * Без поддержки API или при prefers-reduced-motion тема меняется мгновенно.
 * Вид иконки задаёт CSS по html[data-theme], поэтому она верна уже на первой отрисовке.
 */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const maskId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const dark = useResolvedTheme() === "dark";

  function toggle(event: React.MouseEvent<HTMLButtonElement>) {
    const next = dark ? "light" : "dark";
    const doc = document as TransitionDocument;
    if (!doc.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setThemeMode(next);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const root = document.documentElement;
    root.setAttribute("data-theme-vt", "");
    // Под круговым раскрытием цвета меняются разом, а сотни переходов цвета только заняли бы основной поток.
    // Правило живёт лишь на время смены: постоянный селектор «*» замедлял бы каждый пересчёт стилей.
    const freeze = document.createElement("style");
    freeze.textContent = "*:not(.theme-toggle-core,.theme-toggle-cut,.theme-toggle-rays),*::before,*::after{transition:none!important}";
    document.head.appendChild(freeze);
    const transition = doc.startViewTransition(() => setThemeMode(next));
    transition.ready
      .then(() => {
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          // Мягкий старт и долгое оседание: круг не «выстреливает» из кнопки, а раскрывается, и край доходит до углов плавно.
          { duration: 620, easing: "cubic-bezier(0.3, 0, 0.1, 1)", pseudoElement: "::view-transition-new(root)" },
        );
      })
      .catch(() => undefined);
    transition.finished.finally(() => {
      root.removeAttribute("data-theme-vt");
      freeze.remove();
    });
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Тёмная тема"
      title={dark ? "Включить светлую тему" : "Включить тёмную тему"}
      onClick={toggle}
      className={`theme-toggle shell-icon-button ${className}`}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
        <mask id={maskId}>
          <rect width="24" height="24" fill="white" />
          <circle className="theme-toggle-cut" cx="17" cy="7" r="5.2" fill="black" />
        </mask>
        <circle className="theme-toggle-core" cx="12" cy="12" r="4.6" fill="currentColor" mask={`url(#${maskId})`} />
        <g className="theme-toggle-rays" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
            <line key={angle} x1="12" y1="2.2" x2="12" y2="4.1" transform={`rotate(${angle} 12 12)`} />
          ))}
        </g>
      </svg>
    </button>
  );
}
