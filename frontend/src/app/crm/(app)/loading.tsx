export default function CrmLoading() {
  return (
    <div className="skeleton" aria-busy="true" aria-live="polite">
      <div className="mb-4 h-7 w-48 bg-subtle" />
      <div className="mb-4 grid grid-cols-4 overflow-hidden border border-line bg-surface" style={{ borderRadius: "var(--r-ctl)" }}>
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-14 border-l border-line first:border-l-0" />
        ))}
      </div>
      <div className="h-[calc(100vh-240px)] border border-line bg-surface" style={{ borderRadius: "var(--r-ctl)" }} />
    </div>
  );
}
