"use client";

import { useMemo, type KeyboardEvent } from "react";
import { CalendarClock, Check, Clock } from "lucide-react";
import { formatArea, formatMoney, unitTotal, type Unit, type UnitStatus } from "@wedom/shared";
import { STATUS_LABEL } from "@wedom/ui";
import { RESERVED_HATCH, UNIT_PAINT, unitRoomsLabel } from "@/features/sales/labels";

export const STATUS_ORDER: UnitStatus[] = ["available", "reserved", "installment", "sold"];

/** Цвета полосы продаж: те же семейства, что у клеток, но проверенные как набор (workspace.css). */
export const STATUS_BAR: Record<UnitStatus, string> = {
  available: "var(--bar-free)",
  reserved: "var(--bar-res)",
  installment: "var(--bar-ins)",
  sold: "var(--bar-sold)",
};

/** Статус не только цветом: у занятых помещений в углу клетки стоит значок. */
const STATUS_MARK = { reserved: Clock, installment: CalendarClock, sold: Check } as const;

export const compactMoney = (unit: Pick<Unit, "areaSqm" | "pricePerSqm" | "currency">) =>
  `${Math.round(unitTotal(unit)).toLocaleString("ru-RU")} ${unit.currency === "USD" ? "$" : "с."}`;

const areaShort = (value: number) => `${(Math.round(value * 10) / 10).toLocaleString("ru-RU", { minimumFractionDigits: 1 })} м²`;

export function countByStatus(units: Unit[]): Record<UnitStatus, number> {
  const counts: Record<UnitStatus, number> = { available: 0, reserved: 0, installment: 0, sold: 0 };
  for (const unit of units) counts[unit.status] += 1;
  return counts;
}

/**
 * Дом целиком: подъезды колонками, этажи строками сверху вниз. Фильтры не вырезают клетки, а приглушают несовпавшие:
 * форма дома остаётся, и видно, где именно лежат подходящие квартиры. `matches === null` — фильтров нет.
 */
export function ChessGrid({
  units,
  matches,
  present,
  floor,
  onPickFloor,
  onSelect,
}: {
  units: Unit[];
  matches: Set<string> | null;
  present: boolean;
  floor: number | null;
  onPickFloor: (floor: number) => void;
  onSelect: (unitId: string) => void;
}) {
  const entrances = useMemo(() => {
    const grouped = new Map<number, Map<number, Unit[]>>();
    for (const unit of units) {
      const floors = grouped.get(unit.entrance) ?? new Map<number, Unit[]>();
      const cells = floors.get(unit.floor) ?? [];
      cells.push(unit);
      floors.set(unit.floor, cells);
      grouped.set(unit.entrance, floors);
    }
    return [...grouped.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([entrance, floors]) => ({
        entrance,
        free: [...floors.values()].flat().filter((unit) => unit.status === "available").length,
        total: [...floors.values()].flat().length,
        floors: [...floors.entries()]
          .sort((a, b) => b[0] - a[0])
          .map(([level, cells]) => ({
            floor: level,
            cells: [...cells].sort((a, b) => a.unitNumber.localeCompare(b.unitNumber, "ru", { numeric: true })),
          })),
      }));
  }, [units]);

  if (!units.length) {
    return <p className="px-3 py-10 text-center text-[13px] text-secondary">В этом блоке нет помещений</p>;
  }

  // Стрелки двигают фокус по клеткам: влево-вправо по этажу, вверх-вниз — в соседний этаж того же подъезда.
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const key = event.key;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(key)) return;
    const cell = (event.target as HTMLElement).closest<HTMLElement>("[data-chess-cell]");
    const row = cell?.closest<HTMLElement>("[data-chess-row]");
    if (!cell || !row) return;
    event.preventDefault();
    const siblings = Array.from(row.querySelectorAll<HTMLElement>("[data-chess-cell]"));
    const index = siblings.indexOf(cell);
    let target: HTMLElement | undefined;
    if (key === "ArrowLeft") target = siblings[index - 1];
    else if (key === "ArrowRight") target = siblings[index + 1];
    else {
      const column = row.parentElement;
      const rows = column ? Array.from(column.querySelectorAll<HTMLElement>("[data-chess-row]")) : [];
      const next = rows[rows.indexOf(row) + (key === "ArrowDown" ? 1 : -1)];
      const cells = next ? Array.from(next.querySelectorAll<HTMLElement>("[data-chess-cell]")) : [];
      target = cells[Math.min(index, cells.length - 1)];
    }
    target?.focus();
  }

  return (
    // Этаж — всегда одна строка, подъезды идут ровными колонками; если не помещается, сетка прокручивается вбок.
    <div className="overflow-x-auto overscroll-x-contain pb-2" onKeyDown={onKeyDown}>
      <div className="flex w-max items-start gap-8">
        {entrances.map((group) => (
          <section key={group.entrance} className="shrink-0" aria-label={`Подъезд ${group.entrance}`}>
            <h3 className="chess-ent">
              <span>
                Подъезд <span className="num">{group.entrance}</span>
              </span>
              <span className="chess-ent-count">
                <span className="num">{group.free}</span> из <span className="num">{group.total}</span> свободно
              </span>
            </h3>
            <div className="flex flex-col gap-1.5">
              {group.floors.map((row) => (
                <div key={row.floor} data-chess-floor={`${group.entrance}/${row.floor}`} data-chess-row="" className="chess-row">
                  <button
                    type="button"
                    className="chess-floor num"
                    aria-pressed={floor === row.floor}
                    aria-label={`Этаж ${row.floor}: ${floor === row.floor ? "показать все этажи" : "выделить этаж"}`}
                    title="Выделить этаж"
                    onClick={() => onPickFloor(row.floor)}
                  >
                    {row.floor}
                  </button>
                  <div className="flex gap-1.5">
                    {row.cells.map((unit) => (
                      <ChessCell key={unit.id} unit={unit} present={present} dim={matches !== null && !matches.has(unit.id)} onSelect={onSelect} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function ChessCell({ unit, present, dim, onSelect }: { unit: Unit; present: boolean; dim: boolean; onSelect: (unitId: string) => void }) {
  const paint = UNIT_PAINT[unit.status];
  const rooms = unitRoomsLabel(unit);
  const area = formatArea(unit.areaSqm);
  const status = STATUS_LABEL[unit.status];
  const price = formatMoney(unitTotal(unit), unit.currency);
  const Mark = unit.status === "available" ? null : STATUS_MARK[unit.status];
  return (
    <button
      type="button"
      data-chess-cell=""
      data-dim={dim}
      onClick={() => onSelect(unit.id)}
      title={present ? `${unit.unitNumber} · ${rooms} · ${area} · ${status}` : `${unit.unitNumber} · ${rooms} · ${area} · ${price} · ${status}`}
      aria-label={present ? `${unit.unitNumber}, ${rooms}, ${area}, ${status}` : `${unit.unitNumber}, ${rooms}, ${area}, ${price}, ${status}`}
      className="chess-cell"
      style={{
        backgroundColor: paint.background,
        backgroundImage: unit.status === "reserved" ? RESERVED_HATCH : undefined,
        borderColor: paint.border,
        color: paint.color,
      }}
    >
      <span className="num chess-cell-no">{unit.unitNumber}</span>
      {Mark ? <Mark size={12} strokeWidth={2.4} className="chess-cell-mark" aria-hidden /> : null}
      <span className="chess-cell-meta">
        {rooms} · <span className="num">{areaShort(unit.areaSqm)}</span>
      </span>
      {present ? <span className="chess-cell-price">{status}</span> : <span className="num chess-cell-price">{compactMoney(unit)}</span>}
    </button>
  );
}

/** Статусы одновременно и легенда, и фильтр: нажатие оставляет в подсветке только эти квартиры. */
export function StatusChips({
  counts,
  active,
  onToggle,
}: {
  counts: Record<UnitStatus, number>;
  active: UnitStatus[];
  onToggle: (status: UnitStatus) => void;
}) {
  return (
    <div className="chess-group" role="group" aria-label="Статус помещения">
      {STATUS_ORDER.map((status) => (
        <button key={status} type="button" className="chess-chip" aria-pressed={active.includes(status)} onClick={() => onToggle(status)}>
          <StatusSwatch status={status} />
          {STATUS_LABEL[status]}
          <span className="num chess-chip-count">{counts[status]}</span>
        </button>
      ))}
    </div>
  );
}

export function StatusSwatch({ status }: { status: UnitStatus }) {
  const paint = UNIT_PAINT[status];
  return (
    <span
      className="chess-swatch"
      style={{
        backgroundColor: paint.background,
        backgroundImage: status === "reserved" ? RESERVED_HATCH : undefined,
        borderColor: paint.border,
      }}
      aria-hidden
    />
  );
}

/** Простая легенда без счётчиков: для плана этажа и показа клиенту. */
export function StatusLegend() {
  return (
    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5">
      {STATUS_ORDER.map((status) => (
        <span key={status} className="inline-flex items-center gap-1.5 text-[12px] text-secondary">
          <StatusSwatch status={status} />
          {STATUS_LABEL[status]}
        </span>
      ))}
    </div>
  );
}

/** Одна полоса долей статусов блока: видно готовность продаж без отдельного ряда показателей. */
export function StatusBar({ counts }: { counts: Record<UnitStatus, number> }) {
  const total = STATUS_ORDER.reduce((sum, status) => sum + counts[status], 0);
  if (!total) return null;
  return (
    <div className="chess-bar" aria-hidden>
      {[...STATUS_ORDER].reverse().filter((status) => counts[status] > 0).map((status) => (
        <span key={status} title={`${STATUS_LABEL[status]}: ${counts[status]}`} style={{ flexGrow: counts[status], flexBasis: 0, background: STATUS_BAR[status] }} />
      ))}
    </div>
  );
}
