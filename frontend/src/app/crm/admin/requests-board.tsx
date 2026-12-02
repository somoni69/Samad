"use client";

import { useState, type ReactNode } from "react";
import { Icon } from "@/components/icons/icon";
import { useStickyList } from "@/lib/use-sticky-list";
import type { ContactRequestRow } from "./requests";

type Status = ContactRequestRow["status"];

const LANES: { status: Status; label: string; mark: string }[] = [
  { status: "new", label: "Новые", mark: "var(--c-field)" },
  { status: "in_work", label: "В работе", mark: "var(--c-action)" },
  { status: "done", label: "Подключены", mark: "var(--s-sold-line)" },
  { status: "rejected", label: "Отказ", mark: "var(--c-bad)" },
];

const shortFormat = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Dushanbe", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const digits = (value: string) => value.replace(/\D/g, "");

/** Заявку с уже созданной компанией не тащат: она закрыта подключением, а не сменой статуса. */
const movable = (row: ContactRequestRow) => !(row.status === "done" && row.tenantId);

/**
 * Доска заявок, как воронка лидов в CRM: колонка — статус, карточку переносят мышью.
 * Перенос в «Подключены» не меняет статус сам: он открывает окно создания компании, как кнопка «Подключить».
 */
export function RequestsBoard({
  rows,
  disabled,
  actions,
  onMove,
}: {
  rows: ContactRequestRow[];
  disabled: boolean;
  actions: (row: ContactRequestRow) => ReactNode;
  onMove: (row: ContactRequestRow, status: Status) => void;
}) {
  const [collapsed, toggle] = useStickyList<Status>("samad.admin.requests.collapsed", ["rejected"]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<Status | null>(null);

  function drop(status: Status, id: string) {
    const row = rows.find((item) => item.id === id);
    setDragId(null);
    setOver(null);
    if (row && row.status !== status && movable(row)) onMove(row, status);
  }

  const dropTarget = (status: Status) => ({
    onDragOver: (event: React.DragEvent) => {
      if (!dragId) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      if (over !== status) setOver(status);
    },
    onDrop: (event: React.DragEvent) => {
      event.preventDefault();
      drop(status, event.dataTransfer.getData("text/plain") || dragId || "");
    },
  });

  return (
    <div className="overflow-x-auto">
      <div
        className="board-grid grid gap-2.5"
        style={{
          gridTemplateColumns: LANES.map((lane) => (collapsed.includes(lane.status) ? "44px" : "minmax(var(--lane), 1fr)")).join(" "),
          minWidth: `calc(var(--lane) * ${LANES.length - collapsed.length} + ${44 * collapsed.length}px)`,
        }}
      >
        {LANES.map((lane) => {
          const items = rows.filter((row) => row.status === lane.status);
          if (collapsed.includes(lane.status)) {
            return (
              <button
                key={lane.status}
                type="button"
                onClick={() => toggle(lane.status)}
                {...dropTarget(lane.status)}
                aria-label={`Развернуть колонку ${lane.label}`}
                title="Развернуть"
                className="board-folded"
                style={{ ["--mark" as string]: lane.mark }}
              >
                <span className="board-dot" aria-hidden />
                <span className="board-count num">{items.length}</span>
                <span style={{ writingMode: "vertical-rl" }}>{lane.label}</span>
              </button>
            );
          }
          return (
            <section
              key={lane.status}
              aria-label={lane.label}
              className="board-lane"
              data-over={over === lane.status && Boolean(dragId)}
              style={{ ["--mark" as string]: lane.mark }}
              {...dropTarget(lane.status)}
            >
              <div className="board-head">
                <span className="board-dot" aria-hidden />
                <h2 className="board-title">{lane.label}</h2>
                <span className="board-count num">{items.length}</span>
                <button type="button" aria-label={`Свернуть колонку ${lane.label}`} title="Свернуть" className="board-icon-btn" onClick={() => toggle(lane.status)}>
                  <Icon name="caret-right" weight="bold" size={14} aria-hidden className="rotate-180" />
                </button>
              </div>
              <div className="flex min-h-24 flex-col gap-1.5">
                {items.length === 0 ? <p className="board-empty">Пусто</p> : null}
                {items.map((row) => (
                  <RequestCard
                    key={row.id}
                    row={row}
                    draggable={!disabled && movable(row)}
                    dragging={dragId === row.id}
                    onDragStart={() => setDragId(row.id)}
                    onDragEnd={() => {
                      setDragId(null);
                      setOver(null);
                    }}
                    actions={actions(row)}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function RequestCard({
  row,
  draggable,
  dragging,
  onDragStart,
  onDragEnd,
  actions,
}: {
  row: ContactRequestRow;
  draggable: boolean;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  actions: ReactNode;
}) {
  const tone = row.status === "done" ? "done" : row.status === "rejected" ? "lost" : "none";
  return (
    <article
      draggable={draggable}
      onDragStart={(event) => {
        event.dataTransfer.setData("text/plain", row.id);
        event.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      data-tone={tone}
      data-dragging={dragging}
      className={`task-card ${draggable ? "cursor-grab active:cursor-grabbing" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 break-words text-[13px] font-semibold leading-5 text-ink">{row.company || <span className="font-normal text-muted">Компания не указана</span>}</div>
        <span className="num shrink-0 text-[12px] leading-5 text-muted">{shortFormat.format(new Date(row.createdAt))}</span>
      </div>
      <div className="mt-1 truncate text-[12px] text-secondary" title={row.name}>
        {row.name}
      </div>
      {row.comment ? (
        <p className="mt-1.5 line-clamp-2 text-[12px] leading-4 text-secondary" title={row.comment}>
          {row.comment}
        </p>
      ) : null}
      {row.note ? (
        <p className="mt-1.5 line-clamp-2 border-l-2 border-line pl-2 text-[12px] leading-4 text-ink" title={`${row.note}${row.handledBy ? ` — ${row.handledBy}` : ""}`}>
          {row.note}
        </p>
      ) : null}
      <div className="-mb-1 -mr-1.5 mt-2 flex items-center gap-1">
        <a href={`tel:+${digits(row.phone)}`} className="task-phone num min-w-0 flex-1 truncate" title="Позвонить">
          <Icon name="phone" size={12} aria-hidden />
          {row.phone}
        </a>
        {actions}
      </div>
    </article>
  );
}
