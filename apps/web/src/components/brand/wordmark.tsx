/**
 * Логотип Samad: «Sa» синим с точкой над «a», «mad» — цветом текста.
 * По умолчанию следует теме (переменные --wm-* в globals.css): на светлом #2B5ED3 / #0B0D12,
 * на тёмном #7f9fe6 / белый. `onDark` принудительно включает тёмный вариант.
 */
export function Wordmark({ size = 22, onDark }: { size?: number; onDark?: boolean }) {
  const dot = Math.max(3, Math.round(size * 0.16));
  const accent = onDark ? "#7f9fe6" : "var(--wm-sa)";
  return (
    <span
      className="inline-flex items-baseline leading-none select-none"
      style={{ fontSize: size, fontWeight: 800, letterSpacing: "-0.05em" }}
    >
      <span style={{ color: accent }}>
        S
        <span className="relative inline-block">
          a
          <span
            aria-hidden
            className="absolute left-1/2 -translate-x-1/2 rounded-full"
            style={{ width: dot, height: dot, background: accent, top: -dot * 0.35 }}
          />
        </span>
      </span>
      <span style={{ color: onDark ? "#FFFFFF" : "var(--wm-mad)" }}>mad</span>
    </span>
  );
}
