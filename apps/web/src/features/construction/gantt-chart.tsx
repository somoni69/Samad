"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { daysBetween, formatDate, formatQty, shiftDays, type GanttModel, type WorkStatus } from "@wedom/shared";
import { cn } from "@wedom/ui";

const ROW_HEIGHT = 56;
const HEAD_PRIMARY = 26;
const HEAD_SECONDARY = 24;
const HEAD = HEAD_PRIMARY + HEAD_SECONDARY;
const GRID = "grid grid-cols-[168px_minmax(0,1fr)] md:grid-cols-[248px_minmax(0,1fr)]";

export type GanttUnit = "week" | "month" | "quarter";

const STATUS_META: Record<WorkStatus, { label: string; color: string }> = {
  done: { label: "Готово", color: "var(--color-ok)" },
  run: { label: "Идёт", color: "var(--color-navy)" },
  ahead: { label: "Впереди", color: "var(--color-strong)" },
  late: { label: "Опаздывает", color: "var(--color-bad)" },
};

const MONTHS = ["Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"];
const QUARTERS = ["I", "II", "III", "IV"];
/** The unstarted part of a plan reads as a hatched calendar block, not as an empty loading bar. */
const PLAN_FILL = "repeating-linear-gradient(135deg, var(--color-canvas) 0, var(--color-canvas) 4px, var(--color-subtle) 4px, var(--color-subtle) 5px)";

interface AxisSpan {
  label: string;
  from: string;
  to: string;
  leftPct: number;
  widthPct: number;
}

interface AxisModel {
  primary: AxisSpan[];
  secondary: AxisSpan[];
}

const pad2 = (value: number) => String(value).padStart(2, "0");
const shortDate = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(2, 4)}`;

function makeSpan(start: string, end: string, from: string, to: string, label: string): AxisSpan {
  // Inclusive of the last day, exactly like ganttModel(): the grid lines and the bars share one coordinate system.
  const span = Math.max(1, daysBetween(start, end) + 1);
  const leftPct = Math.max(0, Math.min(100, (daysBetween(start, from) / span) * 100));
  const rightPct = Math.max(0, Math.min(100, ((daysBetween(start, to) + 1) / span) * 100));
  return { label, from, to, leftPct, widthPct: Math.max(0.2, rightPct - leftPct) };
}

function monthSpans(start: string, end: string, withYear: boolean): AxisSpan[] {
  const [startYear, startMonth] = start.split("-").map(Number);
  let year = startYear;
  let month = startMonth;
  let cursor = start;
  const spans: AxisSpan[] = [];
  while (cursor <= end) {
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const monthEnd = `${year}-${pad2(month)}-${pad2(lastDay)}`;
    const to = monthEnd < end ? monthEnd : end;
    spans.push(makeSpan(start, end, cursor, to, `${MONTHS[month - 1]}${withYear ? ` ${String(year).slice(2)}` : ""}`));
    cursor = shiftDays(to, 1);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return spans;
}

function yearSpans(start: string, end: string): AxisSpan[] {
  let year = Number(start.slice(0, 4));
  let cursor = start;
  const spans: AxisSpan[] = [];
  while (cursor <= end) {
    const yearEnd = `${year}-12-31`;
    const to = yearEnd < end ? yearEnd : end;
    spans.push(makeSpan(start, end, cursor, to, String(year)));
    cursor = shiftDays(to, 1);
    year += 1;
  }
  return spans;
}

function quarterSpans(start: string, end: string): AxisSpan[] {
  let year = Number(start.slice(0, 4));
  let quarter = Math.floor((Number(start.slice(5, 7)) - 1) / 3);
  let cursor = start;
  const spans: AxisSpan[] = [];
  while (cursor <= end) {
    const firstMonth = quarter * 3 + 1;
    const lastMonth = firstMonth + 2;
    const lastDay = new Date(Date.UTC(year, lastMonth, 0)).getUTCDate();
    const quarterEnd = `${year}-${pad2(lastMonth)}-${pad2(lastDay)}`;
    const to = quarterEnd < end ? quarterEnd : end;
    spans.push(makeSpan(start, end, cursor, to, `${QUARTERS[quarter]} кв.`));
    cursor = shiftDays(to, 1);
    quarter += 1;
    if (quarter > 3) {
      quarter = 0;
      year += 1;
    }
  }
  return spans;
}

function weekSpans(start: string, end: string): AxisSpan[] {
  let cursor = start;
  const spans: AxisSpan[] = [];
  while (cursor <= end) {
    const weekEnd = shiftDays(cursor, 6);
    const to = weekEnd < end ? weekEnd : end;
    spans.push(makeSpan(start, end, cursor, to, shortDate(cursor).slice(0, 5)));
    cursor = shiftDays(to, 1);
  }
  return spans;
}

function buildAxis(start: string, end: string, unit: GanttUnit): AxisModel {
  if (unit === "week") return { primary: monthSpans(start, end, true), secondary: weekSpans(start, end) };
  if (unit === "quarter") return { primary: yearSpans(start, end), secondary: quarterSpans(start, end) };
  return { primary: yearSpans(start, end), secondary: monthSpans(start, end, false) };
}

function AxisGrid({ axis }: { axis: AxisModel }) {
  const lines = useMemo(() => {
    const map = new Map<number, "primary" | "secondary">();
    for (const span of axis.secondary) {
      const left = Math.round(span.leftPct * 100) / 100;
      if (left > 0.01 && left < 99.99) map.set(left, "secondary");
    }
    for (const span of axis.primary) {
      const left = Math.round(span.leftPct * 100) / 100;
      if (left > 0.01 && left < 99.99) map.set(left, "primary");
    }
    return [...map.entries()];
  }, [axis]);

  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {lines.map(([left, kind]) => (
        <line
          key={`${left}-${kind}`}
          x1={left}
          x2={left}
          y1={0}
          y2={100}
          stroke="var(--color-line)"
          strokeOpacity={kind === "primary" ? 0.9 : 0.45}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

export function GanttChart({
  model,
  selectedId,
  onSelect,
  onMove,
  unit = "month",
}: {
  model: GanttModel;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onMove?: (id: string, deltaDays: number) => void;
  unit?: GanttUnit;
}) {
  const axis = useMemo(() => buildAxis(model.start, model.end, unit), [model.start, model.end, unit]);
  const timelineRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [timelineWidth, setTimelineWidth] = useState(900);
  // Полоса едет через transform напрямую, без состояния: иначе каждое движение мыши перерисовывает весь график.
  const dragRef = useRef<{ id: string; startX: number; pxPerDay: number; moved: boolean; deltaDays: number; layer: HTMLElement | null } | null>(null);

  const releaseDrag = useCallback(() => {
    const layer = dragRef.current?.layer;
    if (layer) {
      layer.style.transform = "";
      layer.style.willChange = "";
    }
    dragRef.current = null;
  }, []);

  useEffect(() => {
    const node = timelineRef.current;
    if (!node) return;
    const measure = () => setTimelineWidth(node.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // On mount and on every axis change, open the chart around today instead of the project start.
  // The content width changes with the zoom, so an observer catches the new scale after layout.
  useEffect(() => {
    const scroller = scrollRef.current;
    const content = scroller?.firstElementChild;
    if (!scroller || !(content instanceof HTMLElement)) return;
    const alignToday = () => {
      const timeline = timelineRef.current;
      if (!timeline) return;
      const timelineWidth = timeline.getBoundingClientRect().width;
      const labelWidth = Math.max(0, content.clientWidth - timelineWidth);
      const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
      const target = labelWidth + (model.todayPct / 100) * timelineWidth - scroller.clientWidth * 0.62;
      scroller.scrollLeft = Math.max(0, Math.min(max, target));
    };
    alignToday();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(alignToday);
    observer.observe(content);
    return () => observer.disconnect();
  }, [unit, model.start, model.end, model.todayPct]);

  const onBarPointerDown = useCallback(
    (event: React.PointerEvent, id: string, spanDays: number) => {
      if (!onMove || event.button !== 0) return;
      const area = timelineRef.current;
      if (!area) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      const pxPerDay = area.getBoundingClientRect().width / Math.max(1, spanDays);
      const layer = event.currentTarget.parentElement;
      if (layer) layer.style.willChange = "transform";
      dragRef.current = { id, startX: event.clientX, pxPerDay, moved: false, deltaDays: 0, layer };
    },
    [onMove],
  );

  const todayInRange = model.today >= model.start && model.today <= model.end;
  const pxPerPct = timelineWidth / 100;
  const weekStep =
    unit === "week" && axis.secondary.length > 0
      ? Math.max(1, Math.ceil(46 / (timelineWidth / axis.secondary.length)))
      : 1;
  const showsPrimary = (span: AxisSpan) => span.widthPct * pxPerPct >= (unit === "week" ? 52 : 38);
  const showsSecondary = (span: AxisSpan, index: number) => {
    const widthPx = span.widthPct * pxPerPct;
    if (unit === "week") return index % weekStep === 0;
    return widthPx >= (unit === "month" ? 28 : 34);
  };
  // The axis is a real zoom: quarters stay an overview, months open up 1.5 screens, weeks 3 screens.
  const contentWidth = unit === "week" ? "300%" : unit === "month" ? "150%" : "100%";
  const minWidth = unit === "week" ? 1600 : unit === "month" ? 1000 : 760;

  return (
    <section className="w-full" aria-label="Диаграмма Ганта">
      <div className="overflow-hidden border border-line bg-surface" style={{ borderRadius: "var(--r-ctl)" }}>
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-line px-3 py-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-secondary">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted" aria-hidden="true">
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path d="M8 3v4M16 3v4M3 11h18" />
            </svg>
            <span className="num font-medium text-ink">{formatDate(model.start)}</span>
            <span className="text-muted">—</span>
            <span className="num font-medium text-ink">{formatDate(model.end)}</span>
            <span className="text-muted">·</span>
            <span>Работ: <span className="num text-ink">{model.rows.length}</span></span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-5 rounded-ctl border border-line" style={{ background: PLAN_FILL }} aria-hidden="true" />
              План
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-[3px] w-5 rounded-full bg-navy" aria-hidden="true" />
              Факт
            </span>
            <span className="h-3 w-px bg-line" aria-hidden="true" />
            {(Object.keys(STATUS_META) as WorkStatus[]).map((key) => (
              <span key={key} className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: STATUS_META[key].color }} aria-hidden="true" />
                {STATUS_META[key].label}
              </span>
            ))}
            {todayInRange ? (
              <>
                <span className="h-3 w-px bg-line" aria-hidden="true" />
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-terra" aria-hidden="true" />
                  Сегодня
                  <span className="num hidden text-muted sm:inline">{formatDate(model.today)}</span>
                </span>
              </>
            ) : null}
          </div>
        </div>

        <div ref={scrollRef} className="overflow-x-auto overscroll-x-contain bg-surface">
          <div style={{ width: contentWidth, minWidth }}>
            <div className={cn(GRID, "border-b border-line bg-canvas")} style={{ height: HEAD }}>
              <div className="sticky left-0 z-30 flex items-center justify-between border-r border-line bg-canvas px-3">
                <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-secondary">Работа</span>
                <span className="num text-[11px] text-muted">{String(model.rows.length).padStart(2, "0")}</span>
              </div>
              <div ref={timelineRef} className="relative min-w-0">
                <div className="flex border-b border-line/70" style={{ height: HEAD_PRIMARY }}>
                  {axis.primary.map((span, index) => (
                    <div
                      key={`${span.from}-${index}`}
                      className="flex min-w-0 items-center justify-center overflow-hidden border-r border-line/70 px-1 last:border-r-0"
                      style={{ width: `${span.widthPct}%` }}
                      title={`${formatDate(span.from)} — ${formatDate(span.to)}`}
                    >
                      {showsPrimary(span) ? (
                        <span className="truncate text-[10px] font-semibold uppercase tracking-[0.04em] text-secondary">{span.label}</span>
                      ) : null}
                    </div>
                  ))}
                </div>
                <div className="relative flex" style={{ height: HEAD_SECONDARY }}>
                  {axis.secondary.map((span, index) => (
                    <div
                      key={`${span.from}-${index}`}
                      className="flex min-w-0 items-center justify-center border-r border-line/60 last:border-r-0"
                      style={{ width: `${span.widthPct}%` }}
                      title={`${formatDate(span.from)} — ${formatDate(span.to)}`}
                    >
                      {showsSecondary(span, index) ? (
                        <span className="num whitespace-nowrap text-[10px] leading-4 text-muted">{span.label}</span>
                      ) : null}
                    </div>
                  ))}
                  {todayInRange ? (
                    <span
                      className="pointer-events-none absolute bottom-0 z-10 -translate-x-1/2 translate-y-1/2"
                      style={{ left: `${Math.min(98, Math.max(2, model.todayPct))}%` }}
                      aria-hidden="true"
                    >
                      <span className="block h-2 w-2 rounded-full bg-terra ring-2 ring-canvas" />
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div>
              {model.rows.map((row) => {
                const selected = row.id === selectedId;
                const status = STATUS_META[row.status];
                const progressWidth = Math.max(0, Math.min(row.widthPct, (row.widthPct * Math.max(0, Math.min(100, row.progress))) / 100));
                const factEndPct = Math.min(100, row.factLeftPct + row.factWidthPct);
                const rowTitle = [
                  `${row.name}: план ${formatDate(row.start)} — ${formatDate(row.end)}`,
                  row.factStart ? `факт с ${formatDate(row.factStart)}${row.factEnd ? ` до ${formatDate(row.factEnd)}` : ""}` : "",
                  `${formatQty(row.progress)}%`,
                  status.label,
                  row.lateDays > 0 ? `опоздание +${row.lateDays} дн.` : "",
                  row.afterName ? `после «${row.afterName}»` : "",
                  row.note ?? "",
                ]
                  .filter(Boolean)
                  .join("; ");
                return (
                  <div
                    key={row.id}
                    className={cn(GRID, "group border-b border-line transition-colors last:border-b-0", selected ? "bg-tint" : "bg-surface hover:bg-canvas")}
                  >
                    <button
                      type="button"
                      onClick={() => onSelect(row.id)}
                      aria-pressed={selected}
                      title={rowTitle}
                      className={cn(
                        "sticky left-0 z-20 flex min-w-0 flex-col justify-center gap-px border-r border-line px-3 text-left outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-navy",
                        selected ? "bg-tint" : "bg-surface group-hover:bg-canvas",
                      )}
                      style={{ height: ROW_HEIGHT }}
                    >
                      <span className="flex w-full items-baseline justify-between gap-2">
                        <span className="min-w-0 truncate text-[13px] font-medium leading-5 text-ink">{row.name}</span>
                        <span className="num shrink-0 text-[11px] leading-4 text-secondary">{formatQty(row.progress)}%</span>
                      </span>
                      <span className="flex w-full items-center gap-1 overflow-hidden text-[10.5px] leading-4 text-muted">
                        <span className="num truncate">
                          {row.start === row.end ? shortDate(row.start) : `${shortDate(row.start)} — ${shortDate(row.end)}`}
                        </span>
                        {row.lateDays > 0 ? <span className="num hidden shrink-0 font-medium text-bad-ink md:inline">+{row.lateDays} дн.</span> : null}
                      </span>
                      {row.afterName ? <span className="w-full truncate text-[10.5px] leading-4 text-muted">после «{row.afterName}»</span> : null}
                    </button>

                    <div
                      className={cn("relative min-w-0 select-none", selected ? "bg-tint" : "bg-surface group-hover:bg-canvas")}
                      style={{ height: ROW_HEIGHT }}
                      onClick={() => onSelect(row.id)}
                    >
                      <AxisGrid axis={axis} />
                      {todayInRange ? (
                        <span
                          className="pointer-events-none absolute inset-y-0 z-[1] border-l border-dashed border-terra/50"
                          style={{ left: `${model.todayPct}%` }}
                          aria-hidden="true"
                        />
                      ) : null}
                      <div className="absolute inset-0 z-[2]" style={{ touchAction: onMove ? "none" : undefined }}>
                        <span
                          className="absolute rounded-ctl border"
                          style={{
                            left: `${row.leftPct}%`,
                            width: `${row.widthPct}%`,
                            top: 10,
                            height: 15,
                            background: PLAN_FILL,
                            borderColor: row.status === "late" ? "var(--color-bad)" : "var(--color-line)",
                          }}
                          aria-hidden="true"
                        />
                        {progressWidth > 0 ? (
                          <span
                            className="absolute rounded-ctl"
                            style={{ left: `${row.leftPct}%`, width: `${progressWidth}%`, top: 10, height: 15, background: status.color }}
                            aria-hidden="true"
                          />
                        ) : null}
                        {row.factStart && row.factWidthPct > 0 ? (
                          <>
                            <span
                              className="absolute rounded-full"
                              style={{ left: `${row.factLeftPct}%`, width: `${row.factWidthPct}%`, top: 32, height: 3, background: status.color, opacity: 0.9 }}
                              aria-hidden="true"
                            />
                            <span
                              className="absolute h-1.5 w-1.5 -translate-x-1/2 rounded-full ring-2 ring-surface"
                              style={{ left: `${factEndPct}%`, top: 30.5, background: status.color }}
                              aria-hidden="true"
                            />
                          </>
                        ) : null}
                        <div
                          className="absolute active:cursor-grabbing"
                          style={{
                            left: `${row.leftPct}%`,
                            width: `${row.widthPct}%`,
                            top: 6,
                            height: 26,
                            cursor: onMove ? "grab" : "pointer",
                          }}
                          title={onMove ? "Потяните, чтобы сдвинуть план" : undefined}
                          onPointerDown={(event) => onBarPointerDown(event, row.id, Math.max(1, daysBetween(model.start, model.end) + 1))}
                          onPointerMove={(event) => {
                            const state = dragRef.current;
                            if (!state) return;
                            const dx = event.clientX - state.startX;
                            if (Math.abs(dx) > 4) state.moved = true;
                            state.deltaDays = Math.round(dx / state.pxPerDay);
                            if (state.layer) state.layer.style.transform = `translate3d(${dx}px, 0, 0)`;
                          }}
                          onPointerUp={() => {
                            const state = dragRef.current;
                            releaseDrag();
                            if (!state) return;
                            if (state.moved && onMove && state.deltaDays !== 0) {
                              onMove(state.id, state.deltaDays);
                            } else if (!state.moved) {
                              onSelect(row.id);
                            }
                          }}
                          onPointerCancel={releaseDrag}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="border-t border-line bg-canvas px-3 py-2 text-[11px] leading-4 text-muted">
          {onMove ? "Потяните полосу плана, чтобы сдвинуть срок. Нажмите на строку, чтобы открыть работу." : "Нажмите на строку, чтобы открыть работу."}
        </div>
      </div>
    </section>
  );
}
