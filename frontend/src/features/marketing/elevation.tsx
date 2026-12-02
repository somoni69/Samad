"use client";

import Link from "next/link";
import { useId, type CSSProperties } from "react";
import { projectById, type AppState, type Unit, type UnitStatus } from "@wedom/shared";

// Геометрия чертежа в единицах viewBox. Этаж — 3 м, отсюда отметки высот.
const W = 13;
const H = 16;
const GX = 7;
const GE = 22;
const FH = 28;
const PX = 14;
const PT = 14;
const GAP = 56;
const SIDE = 8;
const TOP = 42;
const BOTTOM = 76;

const LABEL: Record<UnitStatus, string> = {
  available: "свободна",
  reserved: "бронь",
  installment: "рассрочка",
  sold: "продана",
};

export type Tower = {
  id: string;
  title: string;
  block: string;
  floors: number;
  entrances: number[];
  per: number;
  units: Unit[];
  sold: number;
  free: number;
};

export function towersOf(state: AppState, ids: string[]): Tower[] {
  return ids
    .map((id) => state.blocks.find((block) => block.id === id))
    .filter((block): block is NonNullable<typeof block> => Boolean(block))
    .map((block) => {
      const units = state.units.filter(
        (unit) => unit.blockId === block.id && unit.category !== "parking" && unit.category !== "storage",
      );
      const entrances = [...new Set(units.map((unit) => unit.entrance))].sort((a, b) => a - b);
      const floors = Math.max(1, ...units.map((unit) => unit.floor));
      const per = Math.max(
        1,
        ...entrances.flatMap((entrance) =>
          [...new Set(units.map((unit) => unit.floor))].map(
            (floor) => units.filter((unit) => unit.floor === floor && unit.entrance === entrance).length,
          ),
        ),
      );
      return {
        id: block.id,
        title: projectById(state, block.projectId)?.name.replace("ЖК ", "") ?? "",
        block: block.name,
        floors,
        entrances,
        per,
        units,
        sold: units.filter((unit) => unit.status === "sold" || unit.status === "installment").length,
        free: units.filter((unit) => unit.status === "available").length,
      };
    })
    .filter((tower) => tower.units.length > 0);
}

/** Слот окна в подъезде: по двум последним цифрам номера (701 → 0), иначе по порядку. */
export function slotOf(unit: Unit, per: number, fallback: number) {
  const n = Number.parseInt(unit.unitNumber.slice(-2), 10);
  return Number.isFinite(n) && n > 0 ? (n - 1) % per : fallback;
}

export function Elevation({ state, ids, className = "" }: { state: AppState; ids: string[]; className?: string }) {
  // Два чертежа на странице (телефон и десктоп): id узоров должны быть свои у каждого.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const hatchId = `elev-hatch-${uid}`;
  const earthId = `elev-earth-${uid}`;
  const towers = towersOf(state, ids);
  // Нет ни одной башни (на лендинге под живой сессией CRM в состоянии нет блоков примера): Math.max() пустого
  // списка даёт -Infinity, и браузер сыплет ошибками про отрицательные размеры SVG.
  if (towers.length === 0) return null;
  const widthOf =(tower: Tower) =>
    PX * 2 + tower.entrances.length * tower.per * W + tower.entrances.length * (tower.per - 1) * GX + (tower.entrances.length - 1) * GE;
  const tallest = Math.max(...towers.map((tower) => tower.floors));
  const ground = TOP + tallest * FH + PT;
  const total = SIDE * 2 + towers.reduce((acc, tower) => acc + widthOf(tower), 0) + GAP * (towers.length - 1);
  const height = ground + BOTTOM;
  let cursor = SIDE;

  return (
    <svg
      className={`elev ${className}`}
      viewBox={`0 0 ${total} ${height}`}
      preserveAspectRatio="xMinYMax meet"
      role="group"
      aria-label="Фасады жилых комплексов на примере. Каждое окно — квартира, заливка — её статус."
      style={{ "--hatch": `url(#${hatchId})` } as CSSProperties}
    >
      <defs>
        <pattern id={hatchId} patternUnits="userSpaceOnUse" width="4" height="4" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="4" className="elev-hatch-line" />
        </pattern>
        <pattern id={earthId} patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(-45)">
          <line x1="0" y1="0" x2="0" y2="7" className="elev-earth-line" />
        </pattern>
      </defs>

      <rect x="0" y={ground} width={total} height="12" fill={`url(#${earthId})`} className="elev-earth" />
      <line x1="0" y1={ground} x2={total} y2={ground} className="elev-ground" />

      {towers.map((tower, towerIx) => {
        const x = cursor;
        const width = widthOf(tower);
        cursor += width + GAP;
        const top = ground - tower.floors * FH - PT;
        const entranceX = (entranceIx: number) => x + PX + entranceIx * (tower.per * W + (tower.per - 1) * GX + GE);
        const windowX = (entranceIx: number, slot: number) => entranceX(entranceIx) + slot * (W + GX);
        const doors: { x: number }[] = [];
        tower.entrances.forEach((entrance, entranceIx) => {
          const groundUnits = tower.units.filter((unit) => unit.floor === 1 && unit.entrance === entrance);
          const taken = new Set(groundUnits.map((unit, ix) => slotOf(unit, tower.per, ix)));
          for (let slot = 0; slot < tower.per; slot++) {
            if (!taken.has(slot)) doors.push({ x: windowX(entranceIx, slot) });
          }
        });
        const soldShare = Math.round((tower.sold / tower.units.length) * 100);

        return (
          <Link
            key={tower.id}
            href="/chessboard"
            className="elev-block"
            style={{ "--b": towerIx } as CSSProperties}
            aria-label={`${tower.title}, ${tower.block}: продано ${soldShare}%, свободно ${tower.free}. Как устроена шахматка`}
          >
            <rect x={x} y={top} width={width} height={ground - top} className="elev-body" pathLength={1} />
            <line x1={x - 5} y1={top} x2={x + width + 5} y2={top} className="elev-roof" />
            {Array.from({ length: tower.floors - 1 }, (_, i) => (
              <line key={i} x1={x} y1={ground - (i + 1) * FH} x2={x + width} y2={ground - (i + 1) * FH} className="elev-slab" />
            ))}
            {tower.entrances.map((entrance, entranceIx) =>
              Array.from({ length: tower.floors }, (_, floorIx) => {
                const floor = floorIx + 1;
                const rowY = ground - floor * FH + 6;
                return tower.units
                  .filter((unit) => unit.floor === floor && unit.entrance === entrance)
                  .sort((a, b) => a.unitNumber.localeCompare(b.unitNumber, "ru"))
                  .map((unit, ix) => (
                    <rect
                      key={unit.id}
                      x={windowX(entranceIx, slotOf(unit, tower.per, ix))}
                      y={rowY}
                      width={W}
                      height={H}
                      className="elev-win"
                      data-s={unit.status}
                    >
                      <title>{`Кв. ${unit.unitNumber} — ${LABEL[unit.status]}`}</title>
                    </rect>
                  ));
              }),
            )}
            {doors.map((door) => (
              <g key={door.x} className="elev-door">
                <rect x={door.x} y={ground - 22} width={W} height={22} />
                <line x1={door.x - 4} y1={ground - 25} x2={door.x + W + 4} y2={ground - 25} />
              </g>
            ))}
            <g className="elev-mark" transform={`translate(${x} ${top - 10})`}>
              <path d="M0 -7 L8 -7 L4 0 Z" />
              <text x="12" y="-1">{`+${(tower.floors * 3).toFixed(1).replace(".", ",")}`}</text>
            </g>
            <text x={x} y={ground + 30} className="elev-name">
              {tower.block}
            </text>
            <text x={x} y={ground + 47} className="elev-note">
              {tower.title}
            </text>
            <text x={x} y={ground + 64} className="elev-note">
              {`продано ${soldShare}%`}
            </text>
          </Link>
        );
      })}
    </svg>
  );
}
