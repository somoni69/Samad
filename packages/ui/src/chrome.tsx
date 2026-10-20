"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "./button";
import { cn } from "./cn";
import { TextField } from "./fields";
import { Select } from "./select";

const panelStyle: CSSProperties = {
  borderRadius: "var(--radius-panel, 8px)",
  boxShadow: "var(--shadow-panel, 0 1px 2px rgba(11, 13, 18, 0.025))",
};

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-y-3 md:flex-row md:flex-wrap md:items-end md:justify-between md:gap-x-6">
      <div className="min-w-0 md:flex-1">
        <h1 className="break-words text-[24px] font-semibold leading-8 tracking-[-0.02em] text-ink">{title}</h1>
        {description ? <p className="mt-1 max-w-3xl text-[13px] leading-5 text-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function KpiGrid({ items }: { items: { label: string; value: string; hint?: string }[] }) {
  return (
    <div
      className="kpi-grid mb-5 grid grid-cols-2 gap-px overflow-hidden border border-line bg-line/70"
      style={{ ...panelStyle, "--kpi-cols": Math.max(items.length, 1) } as CSSProperties}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0 bg-surface px-3 py-3 sm:px-4 sm:py-3.5">
          <div className="text-[12px] font-medium leading-4 text-secondary">{item.label}</div>
          <div className="num mt-1.5 break-words text-[19px] font-semibold leading-7 tracking-[-0.02em] text-ink sm:truncate sm:text-[24px] sm:leading-8" title={item.value}>{item.value}</div>
          {item.hint ? <div className="mt-1 text-[12px] leading-4 text-muted">{item.hint}</div> : null}
        </div>
      ))}
    </div>
  );
}

export function Tabs({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);
  const selectedIndex = tabs.findIndex((tab) => tab.id === value);
  // Callers often recreate their arrays; only membership/order changes need a new observer.
  const tabIds = JSON.stringify(tabs.map((tab) => tab.id));

  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    const track = trackRef.current;
    if (!scroll || !track) return;

    const measure = () => {
      const button = buttonRefs.current.get(value);
      if (!button || !button.offsetWidth) {
        setIndicator(null);
        return;
      }
      const left = button.offsetLeft;
      const width = button.offsetWidth;
      const viewportWidth = scroll.clientWidth;
      const scrollLeft = scroll.scrollLeft;
      setIndicator((previous) => previous?.left === left && previous.width === width ? previous : { left, width });

      // Scroll just this strip, never the page or focus, including external selection changes.
      if (left < scrollLeft) scroll.scrollLeft = Math.max(0, left - 8);
      else if (left + width > scrollLeft + viewportWidth) scroll.scrollLeft = left + width - viewportWidth + 8;
    };

    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(scroll);
    observer.observe(track);
    // Observe siblings too: a changed count or loaded font can move the active button.
    buttonRefs.current.forEach((button) => observer.observe(button));
    return () => observer.disconnect();
  }, [value, tabIds]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    let nextIndex: number;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowUp":
        nextIndex = (index - 1 + tabs.length) % tabs.length;
        break;
      case "ArrowRight":
      case "ArrowDown":
        nextIndex = (index + 1) % tabs.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = tabs.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const next = tabs[nextIndex];
    if (!next) return;
    buttonRefs.current.get(next.id)?.focus({ preventScroll: true });
    onChange(next.id);
  }

  return (
    <div ref={scrollRef} role="group" aria-label="Разделы" className={cn("mb-4 max-w-full overflow-x-auto overscroll-x-contain border-b border-line", className)}>
      <div ref={trackRef} className="relative flex w-max min-w-full gap-1">
        {tabs.map((tab, index) => {
          const active = tab.id === value;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                if (node) buttonRefs.current.set(tab.id, node);
                else buttonRefs.current.delete(tab.id);
              }}
              type="button"
              aria-pressed={active}
              tabIndex={index === (selectedIndex < 0 ? 0 : selectedIndex) ? 0 : -1}
              onClick={() => onChange(tab.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cn("inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-t-[6px] px-3 text-[13px] font-medium outline-none transition-colors duration-[var(--motion-fast,120ms)] ease-[var(--ease-out,cubic-bezier(0.23,1,0.32,1))] focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-navy md:h-10", active ? "text-navy" : "text-secondary hover:bg-canvas hover:text-ink")}
            >
              {tab.label}
              {tab.count !== undefined ? <span className={cn("num inline-block min-w-5 rounded px-1.5 text-center text-[11px] leading-5", active ? "bg-tint text-navy-hover" : "bg-canvas text-secondary")}>{tab.count}</span> : null}
            </button>
          );
        })}
        {indicator ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 h-0.5 w-px origin-left bg-navy transition-transform duration-[var(--motion-normal,180ms)] ease-[var(--ease-out,cubic-bezier(0.23,1,0.32,1))]"
            style={{ transform: `translateX(${indicator.left}px) scaleX(${indicator.width})` }}
          />
        ) : null}
      </div>
    </div>
  );
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-end gap-3 border border-line bg-surface p-3" style={panelStyle}>{children}</div>;
}

/** Ready periods plus «с / по» dates; values are ISO yyyy-mm-dd, empty means no limit. */
export function PeriodFilter({
  today,
  from,
  to,
  onChange,
}: {
  today: string;
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
}) {
  const shift = (days: number) => new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10);
  const presets: Record<string, { from: string; to: string }> = {
    today: { from: today, to: today },
    week: { from: shift(-6), to: today },
    month: { from: `${today.slice(0, 7)}-01`, to: today },
    quarter: { from: shift(-89), to: today },
    year: { from: `${today.slice(0, 4)}-01-01`, to: today },
  };
  const current = Object.entries(presets).find(([, range]) => range.from === from && range.to === to)?.[0] ?? "";
  return (
    <>
      <label className="flex min-w-0 flex-col gap-1.5 text-[12px] leading-4 text-secondary">
        <span className="font-medium">Готовый период</span>
        <Select className="min-w-36" value={current} onChange={(event) => onChange(presets[event.target.value] ?? { from, to })}>
          <option value="">Свой период</option>
          <option value="today">Сегодня</option>
          <option value="week">7 дней</option>
          <option value="month">Месяц</option>
          <option value="quarter">90 дней</option>
          <option value="year">Год</option>
        </Select>
      </label>
      <TextField label="с" type="date" value={from} max={to || undefined} onChange={(event) => onChange({ from: event.target.value, to })} />
      <TextField label="по" type="date" value={to} min={from || undefined} onChange={(event) => onChange({ from, to: event.target.value })} />
      {from || to ? (
        <Button variant="ghost" className="text-[12px] text-navy enabled:hover:bg-tint enabled:hover:text-navy-hover" onClick={() => onChange({ from: "", to: "" })}>
          Сбросить период
        </Button>
      ) : null}
    </>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cn("border border-line bg-surface", className)} style={panelStyle}>
      {children}
    </section>
  );
}
