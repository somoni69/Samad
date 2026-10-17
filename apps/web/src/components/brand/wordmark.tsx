export function Wordmark({ size = 22, onDark = false }: { size?: number; onDark?: boolean }) {
  const dot = Math.max(3, Math.round(size * 0.16));
  return (
    <span
      className="inline-flex items-baseline leading-none select-none"
      style={{ fontSize: size, fontWeight: 800, letterSpacing: "-0.06em" }}
    >
      <span style={{ color: "#2B5ED3" }}>
        W
        <span className="relative inline-block">
          e
          <span
            aria-hidden
            className="absolute left-1/2 -translate-x-1/2 rounded-full"
            style={{ width: dot, height: dot, background: "#2B5ED3", top: -dot * 0.35 }}
          />
        </span>
      </span>
      <span style={{ color: onDark ? "#FFFFFF" : "#0B0D12" }}>Estate</span>
    </span>
  );
}
