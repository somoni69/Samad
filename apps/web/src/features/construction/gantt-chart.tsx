"use client";

import { Fragment } from "react";
import { formatDate, formatQty, type GanttModel } from "@wedom/shared";

const LABEL_WIDTH = 220;
const ROW_HEIGHT = 44;
const HEAD = 32;

export function GanttChart({
  model,
  selectedId,
  onSelect,
}: {
  model: GanttModel;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const chartHeight = HEAD + model.rows.length * ROW_HEIGHT;
  const pinTodayRight = model.todayPct > 78;

  return (
    <section className="w-full overflow-hidden border border-line bg-surface" style={{ borderRadius: 6, minHeight: 320 }} aria-label="Диаграмма Ганта">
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
          <div
            className="flex items-end border-b border-r border-line px-2 pb-1 text-[12px] font-medium text-secondary"
            style={{ height: HEAD }}
          >
            Этап
          </div>
          <div className="border-b border-line" style={{ height: HEAD }} />
          {model.rows.map((row) => {
            const selected = row.id === selectedId;
            const delayed = row.delayDays > 0;
            const barY = (ROW_HEIGHT - 16) / 2;
            const progressWidth = (row.widthPct * Math.max(0, Math.min(100, row.progress))) / 100;
            return (
              <Fragment key={row.id}>
                <button
                  type="button"
                  onClick={() => onSelect(row.id)}
                  className="flex w-full items-center justify-between gap-2 border-b border-r border-line px-2 text-left"
                  style={{
                    height: ROW_HEIGHT,
                    background: selected ? "#E7EEFB" : "#FFFFFF",
                  }}
                  title={delayed ? `+${row.delayDays} дней` : "без отставания"}
                >
                  <span className="min-w-0 truncate text-[13px] text-ink">{row.name}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    {delayed ? <span className="num text-[12px] text-[#7F1D1D]">+{row.delayDays}</span> : null}
                    <span className="num text-[12px] text-secondary">{formatQty(row.progress)}%</span>
                  </span>
                </button>
                <div
                  className="min-w-0 cursor-pointer border-b border-line"
                  style={{ height: ROW_HEIGHT, background: selected ? "#E7EEFB" : "#FFFFFF" }}
                  onClick={() => onSelect(row.id)}
                >
                  <svg
                    width="100%"
                    height="100%"
                    viewBox={`0 0 100 ${ROW_HEIGHT}`}
                    preserveAspectRatio="none"
                    className="block h-full w-full"
                    aria-hidden="true"
                  >
                    <title>
                      {`${row.name}: ${formatDate(row.start)} – ${formatDate(row.end)}, ${formatQty(row.progress)}%${delayed ? `, +${row.delayDays} дней` : ""}`}
                    </title>
                    <rect x={row.leftPct} y={barY} width={row.widthPct} height={16} fill={delayed ? "#FEE2E2" : "#F4F5F7"} />
                    {progressWidth > 0 ? <rect x={row.leftPct} y={barY} width={progressWidth} height={16} fill="#2B5ED3" /> : null}
                    <rect
                      x={row.leftPct}
                      y={barY}
                      width={row.widthPct}
                      height={16}
                      fill="none"
                      stroke={delayed ? "#B91C1C" : "#8C95A2"}
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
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
          className="pointer-events-none absolute top-1.5 whitespace-nowrap bg-surface px-1 text-[11px] text-terra"
          style={{
            left: `calc(${LABEL_WIDTH}px + (100% - ${LABEL_WIDTH}px) * ${model.todayPct} / 100)`,
            transform: pinTodayRight ? "translateX(calc(-100% - 6px))" : "translateX(6px)",
          }}
        >
          Сегодня
        </span>
      </div>
    </section>
  );
}
