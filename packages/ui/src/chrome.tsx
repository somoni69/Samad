"use client";

import { Children, Fragment, isValidElement, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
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
        <h1 id="wedom-page-title" className="break-words font-display text-[26px] font-normal leading-[1.12] tracking-[-0.035em] text-ink [text-wrap:balance] md:text-[30px]">{title}</h1>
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
      // data-thumb: выбранный сегмент рисует общая отметка (.wedom-seg-thumb), она переезжает между сегментами.
      data-thumb={segmented && indicator ? "" : undefined}
      className={cn("mb-4 max-w-full overflow-x-auto overscroll-x-contain", segmented ? "wedom-seg w-fit border border-line bg-surface p-0.5" : "border-b border-line", className)}
      style={segmented ? { borderRadius: "var(--radius-panel, 2px)" } : undefined}
    >
      <div ref={trackRef} className={cn("relative flex w-max", segmented ? "gap-0.5" : "min-w-full gap-1")}>
        {indicator && segmented ? (
          <span aria-hidden="true" className="wedom-seg-thumb" style={{ width: indicator.width, transform: `translateX(${indicator.left}px)` }} />
        ) : null}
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
                // До первого замера (серверная разметка) выбранный сегмент красит себя сам, дальше фон отдаёт отметке.
                active ? (segmented && !indicator ? "bg-subtle text-ink shadow-[inset_0_0_0_1px_var(--c-rule-2)]" : "text-ink") : segmented ? "text-secondary hover:bg-canvas hover:text-ink" : "text-secondary hover:text-ink",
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
            className="pointer-events-none absolute bottom-0 left-0 h-0.5 w-px origin-left bg-ink transition-transform duration-[var(--motion-slow,340ms)] ease-[var(--ease-emph,cubic-bezier(0.2,0,0,1))]"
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

interface FilterChip {
  key: string;
  label: string;
  clear: () => void;
}

const textOf = (node: ReactNode): string => {
  let out = "";
  Children.forEach(node, (child) => {
    if (typeof child === "string" || typeof child === "number") out += child;
    else if (isValidElement(child)) out += textOf((child.props as { children?: ReactNode }).children);
  });
  return out;
};

function optionsOf(node: ReactNode, out: { value: string; label: string }[] = []) {
  Children.forEach(node, (child) => {
    if (!isValidElement(child)) return;
    const props = child.props as { value?: unknown; children?: ReactNode };
    if (child.type === "option") out.push({ value: String(props.value ?? ""), label: textOf(props.children) });
    else if (props.children) optionsOf(props.children, out);
  });
  return out;
}

const dateText = (value: string) => (value ? value.split("-").reverse().join(".") : "");

/**
 * Включённые фильтры берутся прямо из полей панели: выбранный пункт списка и период. Крестик возвращает полю первое значение
 * списка («Все …») или пустой период, поэтому экранам не нужно отдельно описывать плашки.
 */
function collectChips(node: ReactNode, out: FilterChip[] = []): FilterChip[] {
  Children.forEach(node, (child) => {
    if (!isValidElement(child)) return;
    const props = child.props as Record<string, unknown>;
    if (child.type === Fragment) {
      collectChips(props.children as ReactNode, out);
      return;
    }
    if (child.type === PeriodFilter) {
      const from = String(props.from ?? "");
      const to = String(props.to ?? "");
      if (from || to) {
        const onChange = props.onChange as (range: { from: string; to: string }) => void;
        out.push({ key: `period-${out.length}`, label: `Период: ${from && to ? `${dateText(from)}–${dateText(to)}` : from ? `с ${dateText(from)}` : `по ${dateText(to)}`}`, clear: () => onChange({ from: "", to: "" }) });
      }
      return;
    }
    if (typeof props.onChange === "function" && "value" in props && props.children && props.type === undefined) {
      const options = optionsOf(props.children as ReactNode);
      if (options.length < 2) return;
      const empty = options[0].value;
      const value = String(props.value ?? "");
      if (value === empty) return;
      const picked = options.find((option) => option.value === value);
      const onChange = props.onChange as (event: unknown) => void;
      const label = typeof props.label === "string" && props.label ? `${props.label}: ` : "";
      out.push({ key: `select-${out.length}`, label: `${label}${picked?.label ?? value}`, clear: () => onChange({ target: { value: empty }, currentTarget: { value: empty } }) });
    }
  });
  return out;
}

/**
 * Фильтры в один ряд: поиск (primary) всегда на виду, остальные поля — за кнопкой «Фильтры» со счётчиком, а включённые
 * показаны плашками с крестиком и кнопкой «Очистить». Панель скрыта атрибутом hidden, поэтому поля не теряют состояние.
 */
export function Filters({
  primary,
  children,
  activeCount = 0,
  onReset,
}: {
  primary?: ReactNode;
  children: ReactNode;
  /** Сколько фильтров выбрано: число на кнопке и показ «Очистить». */
  activeCount?: number;
  onReset?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const chips = collectChips(children);
  return (
    <div className="contents">
      <div className={`flex flex-wrap items-center gap-2 ${open ? "mb-3" : "mb-4"}`}>
        {/* Телефон: поиск не уже 12rem — плашки фильтров уходят на следующую строку, а не сжимают поле до пары букв. */}
        {primary ? <div className="min-w-[12rem] flex-1 md:w-72 md:min-w-0 md:flex-none">{primary}</div> : null}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="inline-flex h-11 shrink-0 items-center gap-2 border border-strong bg-surface px-3 text-[13px] font-medium text-ink outline-none transition-colors duration-[var(--motion-fast,120ms)] hover:border-field hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy md:h-9"
          style={{ borderRadius: "var(--r-ctl)" }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-muted">
            <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
            <circle cx="16" cy="7" r="2.2" />
            <circle cx="8" cy="17" r="2.2" />
          </svg>
          Фильтры
          {activeCount > 0 ? <span className="num inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-navy px-1.5 text-[11px] font-semibold text-on-navy">{activeCount}</span> : null}
        </button>
        {chips.map((chip) => (
          <span key={chip.key} className="inline-flex h-10 items-center md:h-7 gap-1 whitespace-nowrap rounded-full bg-tint pl-2.5 pr-1 text-[12px] font-medium text-navy">
            {chip.label}
            <button type="button" aria-label={`Убрать фильтр: ${chip.label}`} onClick={chip.clear} className="grid h-10 w-10 place-items-center rounded-full hover:bg-tint-line md:h-5 md:w-5">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </span>
        ))}
        {activeCount > 0 && onReset ? (
          <button type="button" onClick={onReset} className="h-10 px-2 md:h-7 text-[12px] font-semibold text-navy hover:underline">
            Очистить
          </button>
        ) : null}
      </div>
      <div id={panelId} hidden={!open} className="wedom-reveal mb-4 grid w-full grid-cols-2 gap-3 border border-line bg-surface p-3 md:flex md:flex-wrap md:items-end" style={panelStyle}>
        {children}
      </div>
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

/** Переключаемая плашка для короткого выбора («Сегодня», «Через неделю», «Без даты»): нажата — рамка и заливка действия. */
export function Chip({ pressed, onClick, children, className }: { pressed: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "inline-flex h-11 items-center rounded-ctl border px-2.5 text-[12px] font-medium outline-none transition-colors duration-[var(--motion-fast,140ms)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy md:h-7",
        pressed ? "border-navy bg-tint text-navy-hover" : "border-line bg-surface text-secondary hover:bg-canvas hover:text-ink",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Плашка ошибки внутри формы или под таблицей: одна на весь продукт вместо копий с разными отступами. */
export function Alert({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p role="alert" className={cn("rounded-ctl border border-bad bg-bad-bg px-3 py-2 text-[13px] leading-5 text-bad-ink", className)}>
      {children}
    </p>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cn("border border-line bg-surface", className)} style={panelStyle}>
      {children}
    </section>
  );
}
