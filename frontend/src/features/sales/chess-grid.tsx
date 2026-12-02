"use client";

import { useCallback, useMemo, useState, type KeyboardEvent } from "react";
import { formatArea, formatMoney, unitTotal, type Unit, type UnitStatus } from "@wedom/shared";
import { STATUS_LABEL } from "@wedom/ui";
import { StatusDot, StatusTag } from "@/features/sales/status-tag";
import { unitRoomsLabel } from "@/features/sales/labels";

export const STATUS_ORDER: UnitStatus[] = ["available", "reserved", "installment", "sold"];

export function countByStatus(units: Unit[]): Record<UnitStatus, number> {
  const counts: Record<UnitStatus, number> = { available: 0, reserved: 0, installment: 0, sold: 0 };
  for (const unit of units) counts[unit.status] += 1;
  return counts;
}

/** На клетке одна цифра: число комнат; у нежилых — буква (К — коммерция, П — паркинг, Кл — кладовая, С — студия). */
export function tileLabel(unit: Pick<Unit, "category" | "rooms">): string {
  if (unit.category === "commercial") return "К";
  if (unit.category === "parking") return "П";
  if (unit.category === "storage") return "Кл";
  return unit.rooms > 0 ? String(unit.rooms) : "С";
}

interface Tip {
  unit: Unit;
  x: number;
  y: number;
  below: boolean;
}

/**
 * Дом целиком: слева общая ось этажей, дальше подъезды колонками. Клетка — цветной квадрат с одной цифрой; номер, площадь и
 * цена видны в подсказке при наведении, а полная карточка открывается по нажатию. Фильтры не вырезают клетки, а приглушают
 * несовпавшие, поэтому форма дома не ломается. `matches === null` — фильтров нет.
 */
export function ChessGrid({
  units,
  matches,
  present,
  large = false,
  floor,
  onPickFloor,
  onSelect,
}: {
  units: Unit[];
  matches: Set<string> | null;
  present: boolean;
  large?: boolean;
  floor: number | null;
  onPickFloor: (floor: number) => void;
  onSelect: (unitId: string) => void;
}) {
  const [tip, setTip] = useState<Tip | null>(null);
  const byId = useMemo(() => new Map(units.map((unit) => [unit.id, unit])), [units]);

  const model = useMemo(() => {
    const floors = [...new Set(units.map((unit) => unit.floor))].sort((a, b) => b - a);
    const entrances = [...new Set(units.map((unit) => unit.entrance))].sort((a, b) => a - b).map((entrance) => ({
      entrance,
      rows: floors.map((level) => ({
        floor: level,
        cells: units
          .filter((unit) => unit.entrance === entrance && unit.floor === level)
          .sort((a, b) => a.unitNumber.localeCompare(b.unitNumber, "ru", { numeric: true })),
      })),
    }));
    return { floors, entrances };
  }, [units]);

  const show = useCallback(
    (target: HTMLElement | null) => {
      const unit = target ? byId.get(target.dataset.unit ?? "") : undefined;
      if (!target || !unit) {
        setTip(null);
        return;
      }
      const rect = target.getBoundingClientRect();
      const x = Math.min(Math.max(rect.left + rect.width / 2, 110), window.innerWidth - 110);
      const below = rect.top < 130;
      setTip({ unit, x, y: below ? rect.bottom + 8 : rect.top - 8, below });
    },
    [byId],
  );

  // Клетки отдельным элементом: наведение меняет только подсказку и не перерисовывает весь дом.
  const board = useMemo(
    () => (
      <div
        className="chess-board"
        data-size={large ? "lg" : undefined}
        onPointerOver={(event) => {
          const target = event.target as HTMLElement;
          const tile = target.closest<HTMLElement>("[data-unit]");
          // В зазоре между клетками подсказка остаётся, иначе она мигает при движении по дому.
          if (tile || !target.closest(".chess-col")) show(tile);
        }}
        onFocus={(event) => show((event.target as HTMLElement).closest<HTMLElement>("[data-unit]"))}
        onBlur={() => setTip(null)}
      >
        <div className="chess-axis">
          <div className="chess-head" aria-hidden />
          {model.floors.map((level) => (
            <button
              key={level}
              type="button"
              className="chess-floor num"
              aria-pressed={floor === level}
              aria-label={`Этаж ${level}: ${floor === level ? "показать все этажи" : "выделить этаж"}`}
              onClick={() => onPickFloor(level)}
            >
              {level}
            </button>
          ))}
        </div>
        {model.entrances.map((group) => (
          <section key={group.entrance} className="chess-col" aria-label={`Подъезд ${group.entrance}`}>
            <h3 className="chess-head">
              Подъезд <span className="num">{group.entrance}</span>
            </h3>
            {group.rows.map((row) => (
              <div key={row.floor} className="chess-row" data-chess-row="" data-chess-floor={`${group.entrance}/${row.floor}`}>
                {row.cells.map((unit) => {
                  const rooms = unitRoomsLabel(unit);
                  const area = formatArea(unit.areaSqm);
                  return (
                    <button
                      key={unit.id}
                      type="button"
                      className="chess-tile"
                      data-unit={unit.id}
                      data-status={unit.status}
                      data-dim={matches !== null && !matches.has(unit.id)}
                      onClick={() => onSelect(unit.id)}
                      aria-label={present ? `${unit.unitNumber}, ${rooms}, ${area}, ${STATUS_LABEL[unit.status]}` : `${unit.unitNumber}, ${rooms}, ${area}, ${formatMoney(unitTotal(unit), unit.currency)}, ${STATUS_LABEL[unit.status]}`}
                    >
                      {tileLabel(unit)}
                    </button>
                  );
                })}
              </div>
            ))}
          </section>
        ))}
      </div>
    ),
    [model, matches, present, large, floor, onPickFloor, onSelect, show],
  );

  if (!units.length) {
    return <p className="px-3 py-10 text-center text-[13px] text-secondary">В этом блоке нет помещений</p>;
  }

  // Стрелки двигают фокус: влево-вправо по этажу, вверх-вниз — на ближайший этаж с помещениями в том же подъезде.
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const key = event.key;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(key)) return;
    const cell = (event.target as HTMLElement).closest<HTMLElement>("[data-unit]");
    const row = cell?.closest<HTMLElement>("[data-chess-row]");
    if (!cell || !row) return;
    event.preventDefault();
    const siblings = Array.from(row.querySelectorAll<HTMLElement>("[data-unit]"));
    const index = siblings.indexOf(cell);
    let target: HTMLElement | undefined;
    if (key === "ArrowLeft") target = siblings[index - 1];
    else if (key === "ArrowRight") target = siblings[index + 1];
    else {
      const column = row.parentElement;
      const rows = column ? Array.from(column.querySelectorAll<HTMLElement>("[data-chess-row]")) : [];
      let at = rows.indexOf(row);
      const step = key === "ArrowDown" ? 1 : -1;
      while (!target && at + step >= 0 && at + step < rows.length) {
        at += step;
        const cells = Array.from(rows[at].querySelectorAll<HTMLElement>("[data-unit]"));
        target = cells[Math.min(index, cells.length - 1)];
      }
    }
    target?.focus();
  }

  return (
    <div className="chess-scroll" onKeyDown={onKeyDown} onPointerLeave={() => setTip(null)} onScroll={() => setTip(null)}>
      {board}
      {tip ? (
        <div className="chess-tip" role="presentation" aria-hidden style={{ transform: `translate(${tip.x}px, ${tip.y}px) translate(-50%, ${tip.below ? "0" : "-100%"})` }}>
          <div className="chess-tip-title">
            № <span className="num">{tip.unit.unitNumber}</span>
            <span className="chess-tip-sub">
              {unitRoomsLabel(tip.unit)} · {formatArea(tip.unit.areaSqm)}
            </span>
          </div>
          {present ? null : <div className="num chess-tip-price">{formatMoney(unitTotal(tip.unit), tip.unit.currency)}</div>}
          <StatusTag status={tip.unit.status} />
        </div>
      ) : null}
    </div>
  );
}

/** Легенда и фильтр по статусу в одной полосе: цвет, название, сколько таких помещений. Нажатие оставляет в подсветке только их. */
export function ChessLegend({
  counts,
  active,
  onToggle,
}: {
  counts: Record<UnitStatus, number>;
  active: UnitStatus[];
  onToggle: (status: UnitStatus) => void;
}) {
  return (
    <div className="chess-legend" role="group" aria-label="Статус помещения">
      {STATUS_ORDER.map((status) => (
        <button key={status} type="button" className="chess-legend-item" aria-pressed={active.includes(status)} onClick={() => onToggle(status)}>
          <StatusDot status={status} />
          <span className="erp-steady" data-label={STATUS_LABEL[status]}>{STATUS_LABEL[status]}</span>
          <span className="num chess-legend-count">({counts[status]})</span>
        </button>
      ))}
    </div>
  );
}

/** Легенда без счётчиков и без нажатий: для плана этажа и показа клиенту. */
export function StatusLegend() {
  return (
    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-secondary">
      {STATUS_ORDER.map((status) => (
        <StatusTag key={status} status={status} />
      ))}
    </div>
  );
}
