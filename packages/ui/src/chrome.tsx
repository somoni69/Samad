"use client";

import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "./button";
import { cn } from "./cn";
import { TextField } from "./fields";
import { Select } from "./select";

const panelStyle: CSSProperties = {
  borderRadius: "var(--radius-panel, 2px)",
  boxShadow: "var(--shadow-panel, 0 1px 2px oklch(0.23 0.01 70 / 0.04))",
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
        <h1 className="break-words font-display text-[26px] font-normal leading-[1.12] tracking-[-0.035em] text-ink [text-wrap:balance] md:text-[30px]">{title}</h1>
        {description ? <p className="mt-2 max-w-3xl text-[14px] leading-6 text-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Короткий счётчик («34», «1 204») набираем крупно гарнитурой заголовков; деньги и даты — цифровой. */
const isCount = (value: string) => /^\d[\d\s]{0,6}$/.test(value.trim());

/** Показатели — строка колонок с волосяными разделителями, без карточек. */
export function KpiGrid({ items }: { items: { label: string; value: string; hint?: string }[] }) {
  // Суммы показываются целиком: на телефоне сетка с суммами становится списком «подпись — значение»,
  // на широком экране ячейки переносятся раньше, чем шрифт суммы стал бы мельче 15px (--kpi-chars, globals.css).
  const money = items.filter((item) => !isCount(item.value));
  const chars = Math.max(10, ...money.map((item) => item.value.trim().length));
  return (
    <div
      className={cn("kpi-grid mb-5 grid gap-px overflow-hidden border-y border-line bg-line", money.length ? "kpi-ledger grid-cols-1" : "grid-cols-2")}
      style={{ "--kpi-chars": chars } as CSSProperties}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0 bg-canvas px-4 py-4">
          <div className="text-[12px] font-medium leading-4 text-secondary">{item.label}</div>
          <div
            data-kpi-value=""
            className={cn(
              "mt-2 whitespace-nowrap text-ink",
              isCount(item.value) ? "font-display text-[30px] font-light leading-8 tracking-[-0.04em]" : "kpi-money num font-medium leading-8",
            )}
          >
            {item.value}
          </div>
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
  variant = "underline",
  label = "Разделы",
}: {
  tabs: { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
  /**
   * `underline` — подчёркнутые вкладки, как раньше. `segmented` — компактный переключатель в рамке для видов и
   * статусов внутри страницы: он не путается с вкладками разделов, которые оболочка рисует над страницей.
   */
  variant?: "underline" | "segmented";
  /** Подпись группы для скринридера. */
  label?: string;
}) {
  const segmented = variant === "segmented";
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
    <div
      ref={scrollRef}
      role="group"
      aria-label={label}
      className={cn("mb-4 max-w-full overflow-x-auto overscroll-x-contain", segmented ? "wedom-seg w-fit border border-line bg-surface p-0.5" : "border-b border-line", className)}
      style={segmented ? { borderRadius: "var(--radius-panel, 2px)" } : undefined}
    >
      <div ref={trackRef} className={cn("relative flex w-max", segmented ? "gap-0.5" : "min-w-full gap-1")}>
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
              className={cn(
                "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap px-3 text-[13px] font-medium outline-none transition-colors duration-[var(--motion-fast,120ms)] ease-[var(--ease-out,cubic-bezier(0.23,1,0.32,1))] focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-navy",
                segmented ? "h-10 rounded-ctl md:h-8" : "h-11 md:h-10",
                active ? (segmented ? "bg-subtle text-ink shadow-[inset_0_0_0_1px_var(--c-rule-2)]" : "text-ink") : segmented ? "text-secondary hover:bg-canvas hover:text-ink" : "text-secondary hover:text-ink",
              )}
            >
              {tab.label}
              {tab.count !== undefined ? <span className={cn("num inline-block text-[11px] leading-5", active ? "text-ink" : "text-muted")}>{tab.count}</span> : null}
            </button>
          );
        })}
        {indicator && !segmented ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 h-0.5 w-px origin-left bg-ink transition-transform duration-[var(--motion-normal,180ms)] ease-[var(--ease-out,cubic-bezier(0.23,1,0.32,1))]"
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

/**
 * Фильтры без рамки-панели. `primary` (обычно поиск) всегда на виду; остальные поля на телефоне
 * прячутся за кнопкой «Фильтры» со счётчиком выбранных, а на широком экране стоят в одну строку.
 */
export function Filters({
  primary,
  children,
  activeCount = 0,
  onReset,
}: {
  primary?: ReactNode;
  children: ReactNode;
  /** Сколько фильтров выбрано: число на кнопке и показ «Сбросить». */
  activeCount?: number;
  onReset?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="mb-4 flex flex-wrap items-end gap-x-3 gap-y-3">
      {primary ? <div className="min-w-0 flex-1 md:flex-none">{primary}</div> : null}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-11 shrink-0 items-center gap-2 border border-strong bg-surface px-3 text-[13px] font-medium text-ink outline-none transition-colors duration-[var(--motion-fast,120ms)] hover:border-field hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy md:hidden"
        style={{ borderRadius: "var(--r-ctl)" }}
      >
        Фильтры
        {activeCount > 0 ? <span className="num bg-ink px-1.5 text-[11px] font-semibold leading-5 text-canvas" style={{ borderRadius: "var(--r-ctl)" }}>{activeCount}</span> : null}
      </button>
      <div id={panelId} className={cn(open ? "grid w-full grid-cols-2 gap-3" : "hidden", "md:contents")}>
        {children}
      </div>
      {activeCount > 0 && onReset ? (
        <Button variant="ghost" className="text-[12px] text-navy enabled:hover:bg-tint enabled:hover:text-navy-hover" onClick={onReset}>
          Сбросить
        </Button>
      ) : null}
    </div>
  );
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
  const preset = Object.entries(presets).find(([, range]) => range.from === from && range.to === to)?.[0];
  const empty = !from && !to;
  // Поля дат нужны редко: они появляются, только когда выбран «Свой период».
  const [customOpen, setCustomOpen] = useState(false);
  const wasFilled = useRef(!empty);
  useLayoutEffect(() => {
    // Период сбросили снаружи (кнопка «Сбросить» у фильтров) — поля дат тоже убираем.
    if (wasFilled.current && empty) setCustomOpen(false);
    wasFilled.current = !empty;
  }, [empty]);
  const showDates = customOpen || (!empty && !preset);
  const current = showDates ? "custom" : (preset ?? "all");
  return (
    <>
      <label className="flex min-w-0 flex-col gap-1.5 text-[12px] leading-4 text-secondary">
        <span className="font-medium">Период</span>
        <Select
          className="min-w-36"
          value={current}
          onChange={(event) => {
            const next = event.target.value;
            setCustomOpen(next === "custom");
            if (next === "all") onChange({ from: "", to: "" });
            else if (presets[next]) onChange(presets[next]);
          }}
        >
          <option value="all">Всё время</option>
          <option value="today">Сегодня</option>
          <option value="week">7 дней</option>
          <option value="month">Месяц</option>
          <option value="quarter">90 дней</option>
          <option value="year">Год</option>
          <option value="custom">Свой период</option>
        </Select>
      </label>
      {showDates ? (
        <>
          <TextField label="с" type="date" value={from} max={to || undefined} onChange={(event) => onChange({ from: event.target.value, to })} />
          <TextField label="по" type="date" value={to} min={from || undefined} onChange={(event) => onChange({ from, to: event.target.value })} />
        </>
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
