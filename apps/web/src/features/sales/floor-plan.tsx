"use client";

import { formatArea, type Unit } from "@wedom/shared";
import { STATUS_LABEL } from "@wedom/ui";
import { RESERVED_HATCH, UNIT_PAINT } from "@/features/sales/labels";

/** Schematic floor layout built from unit data (entrance, number, area). It is not an architectural drawing: box width follows the area. */
export function FloorPlan({ units, floor, onSelect }: { units: Unit[]; floor: number; onSelect: (unitId: string) => void }) {
  const onFloor = units.filter((unit) => unit.floor === floor);
  const entrances = [...new Set(onFloor.map((unit) => unit.entrance))].sort((a, b) => a - b);
  if (!onFloor.length) {
    return (
      <p className="border border-line bg-surface px-3 py-8 text-center text-[13px] text-secondary" style={{ borderRadius: "var(--r-cell)" }}>
        На этом этаже нет помещений
      </p>
    );
  }
  return (
    <div className="grid gap-3">
      <p className="text-[12px] text-muted">Схема по данным помещений, не чертёж: ширина ячейки пропорциональна площади.</p>
      {entrances.map((entrance) => {
        const cells = onFloor.filter((unit) => unit.entrance === entrance).sort((a, b) => a.unitNumber.localeCompare(b.unitNumber, "ru", { numeric: true }));
        const total = cells.reduce((sum, unit) => sum + unit.areaSqm, 0);
        return (
          <section key={entrance}>
            <h3 className="mb-1 text-[13px] font-medium text-ink">
              Подъезд <span className="num">{entrance}</span> · этаж <span className="num">{floor}</span>
            </h3>
            <div className="flex gap-1 overflow-x-auto border border-strong bg-surface p-1" style={{ borderRadius: "var(--r-cell)" }}>
              {cells.map((unit) => {
                const paint = UNIT_PAINT[unit.status];
                return (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => onSelect(unit.id)}
                    title={`${unit.unitNumber} · ${formatArea(unit.areaSqm)} · ${STATUS_LABEL[unit.status]}`}
                    className="flex h-28 min-w-[72px] flex-col justify-between border p-1.5 text-left text-[12px]"
                    style={{ flex: `${Math.max(unit.areaSqm, 1)} 1 ${Math.round((unit.areaSqm / total) * 100)}%`, backgroundColor: paint.background, backgroundImage: unit.status === "reserved" ? RESERVED_HATCH : undefined, borderColor: paint.border, color: paint.color, borderRadius: "var(--r-cell)" }}
                  >
                    <span className="num font-medium">{unit.unitNumber}</span>
                    <span className="num">{formatArea(unit.areaSqm)}</span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
