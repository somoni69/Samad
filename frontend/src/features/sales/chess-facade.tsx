"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Unit, UnitStatus } from "@wedom/shared";
import { AVAILABLE_MARKER, UNIT_PAINT } from "@/features/sales/labels";
import { DEFAULT_FACADE_FIT, clampFacadeFit, isDefaultFacadeFit, type FacadeFit } from "@/features/sales/facade-fit";

// Цвета чертежа — токены темы (globals.css): атрибуты SVG не понимают var(), поэтому через style.
// Накладки поверх загруженного фото фасада (линии калибровки, подсветка этажа, ярлыки «Верх»/«Низ»)
// остаются белыми/чёрными: фото не меняется вместе с темой.
const INK = { roof: "var(--c-ink-2)", body: "var(--c-paper-2)", line: "var(--c-field)", pier: "var(--c-rule-2)", hot: "var(--c-paper-3)", mark: "var(--c-accent)", label: "var(--c-ink-3)", slab: "var(--c-rule)", ground: "var(--c-rule-2)", door: "var(--c-ink-3)" };

const FLOOR_H = 36;
const ROOF_H = 22;
const GROUND_H = 12;
const LABEL_W = 36;
const PAD_X = 20;
const MIN_PHOTO_W = 320;
const MAX_PHOTO_W = 760;

type Edge = "top" | "bottom";

export function ChessFacade({
  floors,
  entrances,
  units,
  activeFloor,
  onPickFloor,
  facadeImageUrl,
  fit = DEFAULT_FACADE_FIT,
  editing = false,
  containPhoto = false,
  onFitChange,
}: {
  floors: number;
  entrances: number;
  units: Unit[];
  activeFloor: number | null;
  onPickFloor: (floor: number) => void;
  facadeImageUrl: string | null;
  fit?: FacadeFit;
  editing?: boolean;
  containPhoto?: boolean;
  onFitChange?: (fit: FacadeFit) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [drag, setDrag] = useState<Edge | null>(null);
  const [photoRatio, setPhotoRatio] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const photoSrc = facadeImageUrl ? facadeImageUrl.split("?")[0] : null;

  useEffect(() => {
    if (!containPhoto || !photoSrc) {
      setPhotoRatio(null);
      return;
    }
    let active = true;
    const image = new window.Image();
    image.onload = () => {
      if (!active || image.naturalWidth <= 0 || image.naturalHeight <= 0) return;
      setPhotoRatio(image.naturalWidth / image.naturalHeight);
    };
    image.onerror = () => {
      if (active) setPhotoRatio(null);
    };
    image.src = photoSrc;
    return () => {
      active = false;
    };
  }, [containPhoto, photoSrc]);

  const entranceW = entrances <= 2 ? 300 : 200;
  const pier = 10;
  const planInnerW = entrances * entranceW + Math.max(0, entrances - 1) * pier;
  const safeFloors = Math.max(floors, 1);
  const planImageH = safeFloors * FLOOR_H;
  const ratio = containPhoto && facadeImageUrl ? photoRatio : null;
  const innerW = ratio ? Math.min(MAX_PHOTO_W, Math.max(MIN_PHOTO_W, planImageH * ratio)) : planInnerW;
  const imageH = ratio ? innerW / ratio : planImageH;
  const width = LABEL_W + PAD_X + innerW + PAD_X;
  const height = ROOF_H + imageH + GROUND_H + 8;
  const left = LABEL_W + PAD_X;

  const safeFit = clampFacadeFit(fit);
  const regionTop = ROOF_H + imageH * safeFit.top;
  const regionHeight = imageH * (1 - safeFit.top - safeFit.bottom);
  const floorH = regionHeight / safeFloors;
  const calibrated = !isDefaultFacadeFit(safeFit);
  const canEdit = Boolean(editing && facadeImageUrl && onFitChange);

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
  const hoverTop = hover == null ? null : regionTop + (floors - hover) * floorH;

  function moveEdge(clientY: number, edge: Edge) {
    const svg = svgRef.current;
    if (!onFitChange || !svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.height <= 0) return;
    const y = ((clientY - rect.top) / rect.height) * height;
    const fraction = (y - ROOF_H) / imageH;
    const next = edge === "top" ? { ...safeFit, top: fraction } : { ...safeFit, bottom: 1 - fraction };
    onFitChange(clampFacadeFit(next));
  }

  function startDrag(edge: Edge) {
    return (event: ReactPointerEvent<SVGGElement>) => {
      if (!canEdit) return;
      event.preventDefault();
      svgRef.current?.setPointerCapture(event.pointerId);
      setDrag(edge);
    };
  }

  return (
    <div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full max-w-[760px]"
        style={{
          touchAction: canEdit ? "none" : undefined,
          userSelect: canEdit ? "none" : undefined,
          maxWidth: ratio ? Math.min(MAX_PHOTO_W, width) : 760,
          marginInline: ratio ? "auto" : undefined,
        }}
        role="img"
        aria-label="Фасад блока"
        onPointerMove={(event) => {
          if (drag) moveEdge(event.clientY, drag);
        }}
        onPointerUp={(event) => {
          if (!drag) return;
          moveEdge(event.clientY, drag);
          setDrag(null);
          if (svgRef.current?.hasPointerCapture(event.pointerId)) svgRef.current.releasePointerCapture(event.pointerId);
        }}
        onPointerCancel={() => setDrag(null)}
        onLostPointerCapture={() => setDrag(null)}
      >
        <polygon points={`${left},${ROOF_H} ${left + 16},4 ${left + innerW - 16},4 ${left + innerW},${ROOF_H}`} style={{ fill: INK.roof }} />
        <rect x={left} y={ROOF_H - 4} width={innerW} height={4} style={{ fill: INK.roof }} />
        {facadeImageUrl ? (
          <image
            href={photoSrc ?? facadeImageUrl}
            x={left}
            y={ROOF_H}
            width={innerW}
            height={imageH}
            preserveAspectRatio={ratio ? "xMidYMid meet" : "xMidYMid slice"}
          />
        ) : (
          <rect x={left} y={ROOF_H} width={innerW} height={imageH} strokeWidth={1.2} style={{ fill: INK.body, stroke: INK.line }} />
        )}
        {facadeImageUrl
          ? null
          : Array.from({ length: Math.max(0, entrances - 1) }, (_, index) => (
              <rect key={index} x={left + (index + 1) * entranceW + index * pier} y={ROOF_H} width={pier} height={imageH} style={{ fill: INK.pier }} />
            ))}
        {Array.from({ length: floors }, (_, index) => {
          const floor = floors - index;
          const bandTop = regionTop + index * floorH;
          const bandCenter = bandTop + floorH / 2;
          const hot = hover === floor || activeFloor === floor;
          return (
            <g key={floor}>
              {!facadeImageUrl && hot ? <rect x={left} y={bandTop} width={innerW} height={floorH} style={{ fill: INK.hot }} /> : null}
              {activeFloor === floor ? <rect x={left} y={bandTop} width={3} height={floorH} style={{ fill: INK.mark }} /> : null}
              {facadeImageUrl && activeFloor === floor ? (
                <rect x={left} y={bandTop} width={innerW} height={floorH} fill="#FFFFFF" fillOpacity={0.38} pointerEvents="none" />
              ) : null}
              <text className="num" x={8} y={bandCenter} dominantBaseline="middle" fontSize={floorH < 18 ? 9 : 11} style={{ fill: INK.label }}>
                {floor}
              </text>
              {facadeImageUrl
                ? calibrated
                  ? (
                      <>
                        <line x1={left} x2={left + innerW} y1={bandTop} y2={bandTop} stroke="#111315" strokeOpacity={0.22} strokeWidth={2} pointerEvents="none" />
                        <line x1={left} x2={left + innerW} y1={bandTop} y2={bandTop} stroke="#FFFFFF" strokeOpacity={0.62} strokeWidth={1} pointerEvents="none" />
                      </>
                    )
                  : (
                      <line x1={left} x2={left + innerW} y1={bandTop} y2={bandTop} stroke="#FFFFFF" strokeOpacity={0.3} strokeWidth={1} pointerEvents="none" />
                    )
                : Array.from({ length: entrances }, (_, entranceIndex) => {
                    const entrance = entranceIndex + 1;
                    const entranceUnits = units
                      .filter((unit) => unit.floor === floor && unit.entrance === entrance)
                      .sort((a, b) => a.unitNumber.localeCompare(b.unitNumber, "ru", { numeric: true }));
                    return (
                      <EntranceWindows
                        key={entrance}
                        units={entranceUnits}
                        x={left + entranceIndex * (entranceW + pier)}
                        y={bandTop}
                        width={entranceW}
                        floor={floor}
                      />
                    );
                  })}
              {facadeImageUrl ? null : (
                <line x1={left} x2={left + innerW} y1={bandTop + floorH} y2={bandTop + floorH} style={{ stroke: INK.slab }} />
              )}
              <rect
                x={left}
                y={bandTop}
                width={innerW}
                height={floorH}
                fill="transparent"
                style={{ cursor: canEdit ? "default" : "pointer" }}
                pointerEvents={canEdit ? "none" : "auto"}
                role={canEdit ? undefined : "button"}
                tabIndex={canEdit ? -1 : 0}
                aria-label={canEdit ? undefined : `Этаж ${floor}, свободно ${availableByFloor.get(floor) ?? 0}`}
                onMouseEnter={canEdit ? undefined : () => setHover(floor)}
                onMouseLeave={canEdit ? undefined : () => setHover((current) => (current === floor ? null : current))}
                onClick={canEdit ? undefined : () => onPickFloor(floor)}
                onKeyDown={
                  canEdit
                    ? undefined
                    : (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onPickFloor(floor);
                        }
                      }
                }
              />
            </g>
          );
        })}
        {facadeImageUrl && calibrated ? (
          <line
            x1={left}
            x2={left + innerW}
            y1={regionTop + regionHeight}
            y2={regionTop + regionHeight}
            stroke="#111315"
            strokeOpacity={0.22}
            strokeWidth={2}
            pointerEvents="none"
          />
        ) : null}
        {facadeImageUrl && hover != null && hover !== activeFloor && hoverTop != null ? (
          <rect x={left} y={hoverTop} width={innerW} height={floorH} fill="#FFFFFF" fillOpacity={0.28} pointerEvents="none" />
        ) : null}
        {canEdit ? (
          <>
            <FitHandle edge="top" label="Верх" x={left} width={innerW} y={regionTop} onStart={startDrag("top")} />
            <FitHandle edge="bottom" label="Низ" x={left} width={innerW} y={regionTop + regionHeight} onStart={startDrag("bottom")} />
          </>
        ) : null}
        <rect x={left} y={ROOF_H + imageH} width={innerW} height={3} style={{ fill: INK.ground }} />
        <rect x={LABEL_W} y={ROOF_H + imageH + 3} width={innerW + PAD_X * 2} height={GROUND_H} style={{ fill: INK.hot, stroke: INK.pier }} />
      </svg>
      <div className="mt-2 flex h-8 items-center text-[13px] text-secondary">
        {canEdit ? (
          "Потяните линии «Верх» и «Низ» по крыше и земле — этажи разделятся равномерно."
        ) : hover == null ? (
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

function FitHandle({
  edge,
  label,
  x,
  width,
  y,
  onStart,
}: {
  edge: Edge;
  label: string;
  x: number;
  width: number;
  y: number;
  onStart: (event: ReactPointerEvent<SVGGElement>) => void;
}) {
  const cx = x + width / 2;
  return (
    <g onPointerDown={onStart} style={{ cursor: "ns-resize" }} data-edge={edge}>
      <rect x={x} y={y - 10} width={width} height={20} fill="transparent" />
      <line x1={x} x2={x + width} y1={y} y2={y} strokeWidth={2} strokeDasharray="6 4" pointerEvents="none" style={{ stroke: INK.mark }} />
      <rect x={cx - 40} y={y - 12} width={80} height={24} rx={2} fill="#111315" fillOpacity={0.88} />
      <text x={cx} y={y + 0.5} textAnchor="middle" dominantBaseline="middle" fontSize={11} fill="#FFFFFF" pointerEvents="none">
        {label}
      </text>
    </g>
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
