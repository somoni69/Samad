"use client";

import { useMemo } from "react";
import { formatArea, formatMoney, unitTotal, type Unit, type UnitStatus } from "@wedom/shared";
import { STATUS_LABEL } from "@wedom/ui";
import { AVAILABLE_MARKER, RESERVED_HATCH, UNIT_PAINT, unitRoomsLabel } from "@/features/sales/labels";

export function ChessGrid({
  units,
  present,
  onSelect,
}: {
  units: Unit[];
  present: boolean;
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
        floors: [...floors.entries()]
          .sort((a, b) => b[0] - a[0])
          .map(([floor, cells]) => ({
            floor,
            cells: [...cells].sort((a, b) => a.unitNumber.localeCompare(b.unitNumber, "ru", { numeric: true })),
          })),
      }));
  }, [units]);

  if (!units.length) {
    return (
      <p className="border border-line bg-surface px-3 py-8 text-center text-[13px] text-secondary" style={{ borderRadius: 2 }}>
        Нет помещений по фильтру
      </p>
    );
  }

  return (
    // Этаж — всегда одна строка, стояки идут ровными колонками; если не помещается, сетка прокручивается вбок.
    <div className="overflow-x-auto overscroll-x-contain pb-1">
      <div className="flex w-max items-start gap-6">
        {entrances.map((group) => (
          <section key={group.entrance} className="shrink-0">
            <h2 className="mb-2 text-[13px] font-medium text-ink">
              Подъезд <span className="num">{group.entrance}</span>
            </h2>
            <div className="flex flex-col gap-1">
              {group.floors.map((row) => (
                <div key={row.floor} data-chess-floor={`${group.entrance}/${row.floor}`} className="flex items-start gap-1">
                  <div className="num sticky left-0 z-[1] w-12 shrink-0 self-stretch bg-canvas pt-2 text-[11px] text-muted">эт. {row.floor}</div>
                  <div className="flex gap-1">
                    {row.cells.map((unit) => (
                      <ChessCell key={unit.id} unit={unit} present={present} onSelect={onSelect} />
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

function ChessCell({ unit, present, onSelect }: { unit: Unit; present: boolean; onSelect: (unitId: string) => void }) {
  const paint = UNIT_PAINT[unit.status];
  const rooms = unitRoomsLabel(unit);
  const area = formatArea(unit.areaSqm);
  const price = formatMoney(unitTotal(unit), unit.currency);
  const status = STATUS_LABEL[unit.status];
  return (
    <button
      type="button"
      onClick={() => onSelect(unit.id)}
      aria-label={present ? `${unit.unitNumber}, ${rooms}, ${area}, ${status}` : `${unit.unitNumber}, ${rooms}, ${area}, ${price}, ${status}`}
      className="flex w-[136px] shrink-0 cursor-pointer flex-col gap-0.5 border px-2 py-1 text-left transition-opacity duration-100 hover:opacity-80"
      style={{
        backgroundColor: paint.background,
        backgroundImage: unit.status === "reserved" ? RESERVED_HATCH : undefined,
        borderColor: paint.border,
        color: paint.color,
        borderRadius: 2,
        boxShadow: unit.status === "available" ? `inset 2px 0 0 ${AVAILABLE_MARKER}` : undefined,
      }}
    >
      <span className="num text-[13px] font-medium leading-4">{unit.unitNumber}</span>
      <span className="text-[11px] leading-4">{rooms}</span>
      <span className="num text-[11px] leading-4">{area}</span>
      {present ? <span className="text-[11px] leading-4">{status}</span> : <span className="num text-[11px] leading-4">{price}</span>}
    </button>
  );
}

export function StatusLegend() {
  const statuses: UnitStatus[] = ["available", "reserved", "installment", "sold"];
  return (
    <div className="mb-3 flex flex-wrap gap-2">
      {statuses.map((status) => (
        <span key={status} className="inline-flex items-center gap-1 text-[12px] text-secondary">
          <span
            className="inline-block h-3 w-3 border"
            style={{
              backgroundColor: UNIT_PAINT[status].background,
              backgroundImage: status === "reserved" ? RESERVED_HATCH : undefined,
              borderColor: UNIT_PAINT[status].border,
              borderRadius: 2,
              boxShadow: status === "available" ? `inset 2px 0 0 ${AVAILABLE_MARKER}` : undefined,
            }}
            aria-hidden
          />
          {STATUS_LABEL[status]}
        </span>
      ))}
    </div>
  );
}
