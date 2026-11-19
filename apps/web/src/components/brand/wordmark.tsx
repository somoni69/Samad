import { useId } from "react";

/**
 * Знак Samad (public/brand/samad-icon.svg): обсидиановая плитка, белая верхняя половина «S», изумрудная нижняя.
 * Встроен в разметку, чтобы не ждать отдельного запроса; id градиентов уникальны на каждый экземпляр.
 */
export function SamadMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      viewBox="16 16 480 480"
      width={size}
      height={size}
      aria-hidden
      className={`inline-block shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={`${id}o`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#182032" />
          <stop offset="48%" stopColor="#0D121D" />
          <stop offset="100%" stopColor="#06080D" />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0.28" />
        </linearGradient>
        <linearGradient id={`${id}w`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
        <linearGradient id={`${id}e`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="45%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <rect x="16" y="16" width="480" height="480" rx="108" fill={`url(#${id}o)`} />
      <rect x="18.5" y="18.5" width="475" height="475" rx="105.5" fill="none" stroke={`url(#${id}r)`} strokeWidth="3" />
      <path d="M160 106H394L328 172H184V223H268L202 289H160L118 247V148Z" fill={`url(#${id}w)`} />
      <path d="M352 406H118L184 340H328V289H244L310 223H352L394 265V364Z" fill={`url(#${id}e)`} />
    </svg>
  );
}

/**
 * Логотип: знак + «Samad» жирным гротеском. Цвет слова следует теме (--c-ink), на тёмных панелях — белый.
 * `size` — прежняя шкала: высота строки логотипа ≈ size × 1.2.
 */
export function Wordmark({ size = 22, onDark }: { size?: number; onDark?: boolean }) {
  const mark = Math.round(size * 1.2);
  return (
    <span role="img" aria-label="Samad" className="inline-flex shrink-0 select-none items-center align-middle" style={{ gap: Math.round(size * 0.42) }}>
      <SamadMark size={mark} />
      <span
        aria-hidden
        className="font-sans font-[850] leading-none tracking-[-0.045em]"
        style={{ fontSize: Math.round(size * 1.02), color: onDark ? "#FFFFFF" : "var(--c-ink)" }}
      >
        Samad
      </span>
    </span>
  );
}
