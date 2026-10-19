"use client";

import { Fragment, useCallback, useMemo, useRef, useState } from "react";
import { daysBetween, formatDate, formatQty, type GanttModel, type WorkStatus } from "@wedom/shared";

const LABEL_WIDTH = 230;
const ROW_HEIGHT = 46;
const HEAD = 30;

export type GanttUnit = "week" | "month" | "quarter";

const STATUS_PAL: Record<WorkStatus, { label: string; bg: string; border: string; color: string }> = {
  done: { label: "Готово", bg: "#DCFCE7", border: "#15803D", color: "#14532D" },
  run: { label: "Идёт", bg: "#E0F2FE", border: "#0369A1", color: "#0C4A6E" },
  ahead: { label: "Впереди", bg: "#FFFFFF", border: "#94A3B8", color: "#1E293B" },
  late: { label: "Опаздывает", bg: "#FEE2E2", border: "#B91C1C", color: "#7F1D1D" },
};

const MONTHS = ["Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"];

interface AxisCell {
  label: string;
  leftPct: number;
  widthPct: number;
}

function axisCells(start: string, end: string, unit: GanttUnit): AxisCell[] {
  const span = Math.max(1, daysBetween(start, end));
  const cells: AxisCell[] = [];
  const push = (from: string, to: string, label: string) => {
    const fromPct = (daysBetween(start, from) / span) * 100;
    const toPct = (daysBetween(start, to) / span) * 100;
    cells.push({ label, leftPct: fromPct, widthPct: Math.max(1, toPct - fromPct) });
  };
  const [y, m, d] = start.slice(0, 10).split("-").map(Number);
  let cursor = start;
  if (unit !== "week") {
    let year = y;
    let month = m;
    while (cursor <= end) {
      const monthStart = cursor;
      const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const monthEndCursor = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
      const to = monthEndCursor < end ? monthEndCursor : end;
      if (unit === "month") {
        push(monthStart, to, `${MONTHS[month - 1]} ${String(year).slice(2)}`);
      } else {
        push(monthStart, to, `${["I", "II", "III", "IV"][Math.floor((month - 1) / 3)]}·${String(year).slice(2)}`);
      }
      cursor = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
    }
  } else {
    let anchor = cursor;
    while (anchor <= end) {
      const to = daysBetween(anchor, end) < 7 ? end : new Date(Date.parse(anchor) + 6 * 86_400_000).toISOString().slice(0, 10);
      push(anchor, to, anchor.slice(8) + "." + anchor.slice(5, 7));
      anchor = new Date(Date.parse(to) + 86_400_000).toISOString().slice(0, 10);
    }
  }
  return cells;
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
  const cells = useMemo(() => axisCells(model.start, model.end, unit), [model.start, model.end, unit]);
  const chartHeight = HEAD + model.rows.length * ROW_HEIGHT;
  const pinTodayRight = model.todayPct > 78;
  const areaRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number } | null>(null);
  const dragRef = useRef<{ id: string; startX: number; pxPerDay: number; moved: boolean; deltaDays: number } | null>(null);

  const onBarPointerDown = useCallback(
    (event: React.PointerEvent, id: string, spanDays: number) => {
      if (!onMove || event.button !== 0) return;
      const area = areaRef.current;
      if (!area) return;
      const pxPerDay = area.getBoundingClientRect().width / Math.max(1, spanDays);
      dragRef.current = { id, startX: event.clientX, pxPerDay, moved: false, deltaDays: 0 };
      setDrag({ id, dx: 0 });
    },
    [onMove],
  );

  return (
    <section className="w-full" aria-label="Диаграмма Ганта">
      <div className="flex flex-wrap items-center gap-1.5 pb-2 text-[12px]">
        <span className="mr-1 inline-flex items-center gap-1.5 text-secondary">
          <span className="inline-block h-2 w-5" style={{ background: "#EEF1F5", border: "1px solid #8C95A2" }} />
          План
        </span>
        <span className="mr-1 inline-flex items-center gap-1.5 text-secondary">
          <span className="inline-block h-1 w-5" style={{ background: "#2B5ED3" }} />
          Факт
        </span>
        {(Object.keys(STATUS_PAL) as WorkStatus[]).map((key) => (
          <span
            key={key}
            className="inline-flex h-[22px] items-center px-2 text-[11px] font-medium leading-none"
            style={{ background: STATUS_PAL[key].bg, color: STATUS_PAL[key].color, border: `1px solid ${STATUS_PAL[key].border}`, borderRadius: 4 }}
          >
            {STATUS_PAL[key].label}
          </span>
        ))}
        {onMove ? <span className="ml-auto text-[11px] text-muted">Потяните полосу, чтобы сдвинуть план; нажмите — окно работы</span> : null}
      </div>
      <div className="w-full overflow-hidden border border-line bg-surface" style={{ borderRadius: 6, overflowX: "auto" }}>
        <div style={{ minWidth: 760 }}>
          <div className="flex items-center justify-between border-b border-line px-3 py-2 text-[12px] text-secondary">
            <span>
              Начало <span className="num text-ink">{formatDate(model.start)}</span>
            </span>
            <span>
              Окончание <span className="num text-ink">{formatDate(model.end)}</span>
            </span>
          </div>
          <div className="relative" style={{ minHeight: Math.max(320, chartHeight) }}>
            <div className="grid" style={{ gridTemplateColumns: `${LABEL_WIDTH}px minmax(0, 1fr)` }}>
              <div className="flex items-end border-b border-r border-line px-2 pb-1 text-[12px] font-medium text-secondary" style={{ height: HEAD }}>
                Работа
              </div>
              <div className="relative border-b border-line" style={{ height: HEAD }}>
                <div className="absolute inset-0 flex">
                  {cells.map((cell, index) => (
                    <div
                      key={index}
                      className="flex overflow-hidden items-center justify-center border-line px-1 first:border-l-0 text-[10px] whitespace-nowrap text-muted"
                      style={{ width: `${cell.widthPct}%`, borderRight: index < cells.length - 1 ? "1px solid var(--color-line)" : undefined }}
                    >
                      {cell.label}
                    </div>
                  ))}
                </div>
              </div>
              {model.rows.map((row) => {
                const selected = row.id === selectedId;
                const pal = STATUS_PAL[row.status];
                const spanDays = Math.max(1, daysBetween(model.start, model.end));
                const dragging = drag?.id === row.id ? drag.dx : 0;
                const barY = 6;
                const progressWidth = (row.widthPct * Math.max(0, Math.min(100, row.progress))) / 100;
                return (
                  <Fragment key={row.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(row.id)}
                      className="flex w-full flex-col justify-center gap-0.5 border-b border-r border-line px-2 text-left"
                      style={{ height: ROW_HEIGHT, background: selected ? "#E7EEFB" : "#FFFFFF" }}
                    >
                      <span className="flex w-full items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-[13px] text-ink">{row.name}</span>
                        <span className="num shrink-0 text-[12px] text-secondary">{formatQty(row.progress)}%</span>
                      </span>
                      {row.afterName ? (
                        <span className="min-w-0 truncate text-[11px] text-muted">после «{row.afterName}»</span>
                      ) : null}
                    </button>
                    <div
                      ref={row.id === model.rows[0].id ? areaRef : undefined}
                      className="relative min-w-0 border-b border-line"
                      style={{ height: ROW_HEIGHT, background: selected ? "#E7EEFB" : "#FFFFFF" }}
                      onClick={() => onSelect(row.id)}
                    >
                      <div
                        className="absolute inset-0"
                        style={{ transform: `translateX(${dragging}px)`, touchAction: onMove ? "none" : undefined }}
                      >
                        <svg width="100%" height="100%" viewBox={`0 0 100 ${ROW_HEIGHT}`} preserveAspectRatio="none" className="block h-full w-full">
                          <title>
                            {`${row.name}: план ${formatDate(row.start)} – ${formatDate(row.end)}${row.factStart ? `, факт с ${formatDate(row.factStart)}` : ""}${row.factEnd ? ` до ${formatDate(row.factEnd)}` : ""}, ${formatQty(row.progress)}%${row.status === "late" ? `, опоздание +${row.lateDays} дн.` : ""}`}
                          </title>
                          <rect x={row.leftPct} y={barY} width={row.widthPct} height={16} fill="#EEF1F5" />
                          {progressWidth > 0 ? <rect x={row.leftPct} y={barY} width={progressWidth} height={16} fill="#2B5ED3" /> : null}
                          <rect
                            x={row.leftPct}
                            y={barY}
                            width={row.widthPct}
                            height={16}
                            fill="none"
                            stroke={row.status === "late" ? "#B91C1C" : "#8C95A2"}
                            strokeWidth={1}
                            vectorEffect="non-scaling-stroke"
                          />
                          {row.factWidthPct > 0 && row.factStart ? (
                            <rect
                              x={row.factLeftPct}
                              y={barY + 18}
                              width={row.factWidthPct}
                              height={5}
                              fill={pal.border}
                              vectorEffect="non-scaling-stroke"
                            />
                          ) : null}
                        </svg>
                        <div
                          className="absolute"
                          style={{
                            left: `${row.leftPct}%`,
                            top: barY,
                            width: `${row.widthPct}%`,
                            height: 16,
                            cursor: onMove ? "grab" : "pointer",
                          }}
                          onPointerDown={(event) => onBarPointerDown(event, row.id, spanDays)}
                          onPointerMove={(event) => {
                            const state = dragRef.current;
                            if (!state) return;
                            const dx = event.clientX - state.startX;
                            if (Math.abs(dx) > 4) state.moved = true;
                            state.deltaDays = Math.round(dx / state.pxPerDay);
                            setDrag({ id: row.id, dx });
                          }}
                          onPointerUp={() => {
                            const state = dragRef.current;
                            setDrag(null);
                            dragRef.current = null;
                            if (!state) return;
                            if (state.moved && onMove && state.deltaDays !== 0) {
                              onMove(state.id, state.deltaDays);
                            } else if (!state.moved) {
                              onSelect(row.id);
                            }
                          }}
                        />
                      </div>
                    </div>
                  </Fragment>
                );
              })}
            </div>
            <svg
              className="pointer-events-none absolute top-0 h-full"
              style={{ left: LABEL_WIDTH, width: `calc(100% - ${LABEL_WIDTH}px)` }}
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <line x1={model.todayPct} x2={model.todayPct} y1={0} y2={100} stroke="#B84A27" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            </svg>
            <span
              className="pointer-events-none absolute top-1 whitespace-nowrap bg-surface px-1 text-[11px] text-terra"
              style={{
                left: `calc(${LABEL_WIDTH}px + (100% - ${LABEL_WIDTH}px) * ${model.todayPct} / 100)`,
                transform: pinTodayRight ? "translateX(calc(-100% - 6px))" : "translateX(6px)",
              }}
            >
              Сегодня
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
