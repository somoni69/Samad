"use client";

import { useMemo, useState } from "react";
import type { Unit, UnitStatus } from "@wedom/shared";
import { AVAILABLE_MARKER, UNIT_PAINT } from "@/features/sales/labels";

// Цвета чертежа — токены темы (globals.css): атрибуты SVG не понимают var(), поэтому через style.
const INK = { roof: "var(--c-ink-2)", body: "var(--c-paper-2)", line: "var(--c-field)", pier: "var(--c-rule-2)", hot: "var(--c-paper-3)", mark: "var(--c-accent)", label: "var(--c-ink-3)", slab: "var(--c-rule)", ground: "var(--c-rule-2)", door: "var(--c-ink-3)", glass: "var(--c-paper)" };

const FLOOR_H = 36;
const ROOF_H = 22;
const GROUND_H = 12;
const LABEL_W = 36;
const PAD_X = 20;

export function ChessFacade({
  floors,
  entrances,
  units,
  activeFloor,
  onPickFloor,
  facadeImageUrl,
}: {
  floors: number;
  entrances: number;
  units: Unit[];
  activeFloor: number | null;
  onPickFloor: (floor: number) => void;
  facadeImageUrl: string | null;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const entranceW = entrances <= 2 ? 300 : 200;
  const pier = 10;
  const innerW = entrances * entranceW + Math.max(0, entrances - 1) * pier;
  const width = LABEL_W + PAD_X + innerW + PAD_X;
  const height = ROOF_H + Math.max(floors, 1) * FLOOR_H + GROUND_H + 8;
  const left = LABEL_W + PAD_X;

  const availableByFloor = useMemo(() => {
    const map = new Map<number, number>();
    for (let floor = 1; floor <= floors; floor += 1) map.set(floor, 0);
    for (const unit of units) {
      if (unit.status !== "available") continue;
      map.set(unit.floor, (map.get(unit.floor) ?? 0) + 1);
    }
    return map;
  }, [units, floors]);

  const hoverCount = hover == null ? 0 : availableByFloor.get(hover) ?? 0;

  return (
    <div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full max-w-[760px]"
        role="img"
        aria-label="Фасад блока"
      >
        <polygon points={`${left},${ROOF_H} ${left + 16},4 ${left + innerW - 16},4 ${left + innerW},${ROOF_H}`} style={{ fill: INK.roof }} />
        <rect x={left} y={ROOF_H - 4} width={innerW} height={4} style={{ fill: INK.roof }} />
        {facadeImageUrl ? (
          <image
            href={facadeImageUrl}
            x={left}
            y={ROOF_H}
            width={innerW}
            height={Math.max(floors, 1) * FLOOR_H}
            preserveAspectRatio="xMidYMid slice"
          />
        ) : (
          <rect x={left} y={ROOF_H} width={innerW} height={floors * FLOOR_H} strokeWidth={1.2} style={{ fill: INK.body, stroke: INK.line }} />
        )}
        {facadeImageUrl
          ? null
          : Array.from({ length: Math.max(0, entrances - 1) }, (_, index) => (
              <rect key={index} x={left + (index + 1) * entranceW + index * pier} y={ROOF_H} width={pier} height={floors * FLOOR_H} style={{ fill: INK.pier }} />
            ))}
        {Array.from({ length: floors }, (_, index) => {
          const floor = floors - index;
          const y = ROOF_H + index * FLOOR_H;
          const hot = hover === floor || activeFloor === floor;
          return (
            <g key={floor}>
              {!facadeImageUrl && hot ? <rect x={left} y={y} width={innerW} height={FLOOR_H} style={{ fill: INK.hot }} /> : null}
              {activeFloor === floor ? <rect x={left} y={y} width={3} height={FLOOR_H} style={{ fill: INK.mark }} /> : null}
              {facadeImageUrl && activeFloor === floor ? <rect x={left} y={y} width={innerW} height={FLOOR_H} fillOpacity={0.38} pointerEvents="none" style={{ fill: INK.glass }} /> : null}
              <text className="num" x={8} y={y + FLOOR_H / 2} dominantBaseline="middle" fontSize={11} style={{ fill: INK.label }}>
                {floor}
              </text>
              {facadeImageUrl
                ? null
                : Array.from({ length: entrances }, (_, entranceIndex) => {
                    const entrance = entranceIndex + 1;
                    const cells = units
                      .filter((unit) => unit.floor === floor && unit.entrance === entrance)
                      .sort((a, b) => a.unitNumber.localeCompare(b.unitNumber, "ru", { numeric: true }));
                    return (
                      <EntranceWindows
                        key={entrance}
                        units={cells}
                        x={left + entranceIndex * (entranceW + pier)}
                        y={y}
                        width={entranceW}
                        floor={floor}
                      />
                    );
                  })}
              {facadeImageUrl ? (
                <line x1={left} x2={left + innerW} y1={y} y2={y} strokeOpacity={0.3} strokeWidth={1} pointerEvents="none" style={{ stroke: INK.glass }} />
              ) : (
                <line x1={left} x2={left + innerW} y1={y + FLOOR_H} y2={y + FLOOR_H} style={{ stroke: INK.slab }} />
              )}
              <rect
                x={left}
                y={y}
                width={innerW}
                height={FLOOR_H}
                fill="transparent"
                style={{ cursor: "pointer" }}
                role="button"
                tabIndex={0}
                aria-label={`Этаж ${floor}, свободно ${availableByFloor.get(floor) ?? 0}`}
                onMouseEnter={() => setHover(floor)}
                onMouseLeave={() => setHover((current) => (current === floor ? null : current))}
                onClick={() => onPickFloor(floor)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onPickFloor(floor);
                  }
                }}
              />
            </g>
          );
        })}
        {facadeImageUrl && hover != null && hover !== activeFloor ? (
          <rect
            x={left}
            y={ROOF_H + (floors - hover) * FLOOR_H}
            width={innerW}
            height={FLOOR_H}
            style={{ fill: INK.glass }}
            fillOpacity={0.28}
            pointerEvents="none"
          />
        ) : null}
        <rect x={left} y={ROOF_H + floors * FLOOR_H} width={innerW} height={3} style={{ fill: INK.ground }} />
        <rect x={LABEL_W} y={ROOF_H + floors * FLOOR_H + 3} width={innerW + PAD_X * 2} height={GROUND_H} style={{ fill: INK.hot, stroke: INK.pier }} />
      </svg>
      <div className="mt-2 flex h-8 items-center text-[13px] text-secondary">
        {hover == null ? (
          "Наведите на этаж. Нажатие откроет его в сетке. Этаж 1 внизу."
        ) : (
          <>
            Этаж <span className="num mx-1 text-ink">{hover}</span>
            · свободно <span className="num mx-1 text-ink">{hoverCount}</span>
          </>
        )}
      </div>
    </div>
  );
}

function EntranceWindows({
  units,
  x,
  y,
  width,
  floor,
}: {
  units: Unit[];
  x: number;
  y: number;
  width: number;
  floor: number;
}) {
  const gap = 8;
  const winW = 18;
  const winH = floor === 1 ? 12 : 14;
  const total = units.length * winW + Math.max(0, units.length - 1) * gap;
  const start = x + Math.max(8, (width - total) / 2);
  const winY = floor === 1 ? y + 5 : y + 10;
  return (
    <g>
      {units.map((unit, index) => {
        const paint = UNIT_PAINT[unit.status as UnitStatus];
        const wx = start + index * (winW + gap);
        return (
          <g key={unit.id}>
            <rect x={wx} y={winY} width={winW} height={winH} style={{ fill: paint.background, stroke: paint.border }} />
            {unit.status === "available" ? <rect x={wx} y={winY} width={2} height={winH} style={{ fill: AVAILABLE_MARKER }} /> : null}
          </g>
        );
      })}
      {floor === 1 ? <rect x={x + width / 2 - 9} y={y + FLOOR_H - 16} width={18} height={16} style={{ fill: INK.door }} /> : null}
    </g>
  );
}
