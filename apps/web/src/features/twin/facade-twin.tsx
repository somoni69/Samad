"use client";

import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import { PARADISE_PROJECT_ID, formatArea, type Unit, type UnitStatus } from "@wedom/shared";
import { Button, FilterBar, Modal, PageHeader, SelectField, STATUS_LABEL, Tabs, TextField } from "@wedom/ui";
import { UnitDialog } from "@/features/sales/unit-dialog";
import { useRecords } from "@/lib/records";
import { useDemo } from "@/lib/use-demo";
import { TWIN_VIEWS, type Point, type TwinShape } from "./twin-views";

/** Status colours of the facade overlay: one hue per status, the same order as the chessboard legend. */
const TINT: Record<UnitStatus, string> = { available: "#0F766E", reserved: "#CA8A04", installment: "#0369A1", sold: "#15803D" };
const RANK: UnitStatus[] = ["available", "reserved", "installment", "sold"];

type Mapping = { shapes: TwinShape[] };
type Pick = { blockId: string; floor: number | null };
type Hover = { x: number; y: number; title: string; text: string };

const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const pts = (list: Point[]) => list.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ");

/** Floor bands (top floor first) cut from a 4-point contour; each band can be cut again into flats. */
function bands(shape: TwinShape) {
  if (shape.points.length !== 4) return [];
  const [tl, tr, br, bl] = shape.points;
  const count = Math.max(1, shape.floorTo - shape.floorFrom + 1);
  return Array.from({ length: count }, (_, index) => {
    const t0 = index / count;
    const t1 = (index + 1) / count;
    const l0 = lerp(tl, bl, t0);
    const r0 = lerp(tr, br, t0);
    const l1 = lerp(tl, bl, t1);
    const r1 = lerp(tr, br, t1);
    return { floor: shape.floorTo - index, l0, r0, l1, r1 };
  });
}

function cell(band: ReturnType<typeof bands>[number], index: number, count: number): Point[] {
  const s0 = index / count;
  const s1 = (index + 1) / count;
  return [lerp(band.l0, band.r0, s0), lerp(band.l0, band.r0, s1), lerp(band.l1, band.r1, s1), lerp(band.l1, band.r1, s0)];
}

function topStatus(units: Unit[]): UnitStatus | null {
  for (const status of RANK) if (units.some((unit) => unit.status === status)) return status;
  return null;
}

export function FacadeTwin() {
  const state = useDemo();
  const records = useRecords<Mapping>("twin_mapping");
  const [viewId, setViewId] = useState(TWIN_VIEWS[0].id);
  const view = TWIN_VIEWS.find((item) => item.id === viewId) ?? TWIN_VIEWS[0];
  const [rooms, setRooms] = useState("");
  const [status, setStatus] = useState<"" | UnitStatus>("");
  const [flats, setFlats] = useState(false);
  const [hover, setHover] = useState<Hover | null>(null);
  const [pick, setPick] = useState<Pick | null>(null);
  const [unitId, setUnitId] = useState<string | null>(null);
  const [missing, setMissing] = useState<Record<string, boolean>>({});
  const [zoom, setZoom] = useState({ scale: 1, x: 0, y: 0 });
  const pan = useRef<{ x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Editor (director): a draft copy of the contours of this view.
  const isDirector = state.role === "director";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<TwinShape[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [drawing, setDrawing] = useState<Point[] | null>(null);
  const [dragVertex, setDragVertex] = useState<{ id: string; index: number } | null>(null);
  const [saveNote, setSaveNote] = useState("");

  const saved = records.items.find((row) => row.key === view.id)?.data.shapes;
  const shapes = editing ? draft : (saved ?? view.shapes);
  const blocks = state.blocks.filter((block) => block.projectId === PARADISE_PROJECT_ID);
  const blockName = (id: string) => blocks.find((block) => block.id === id)?.name ?? "Блок не найден";

  const units = useMemo(() => state.units.filter((unit) => unit.projectId === PARADISE_PROJECT_ID), [state.units]);
  const matches = (unit: Unit) => (!status || unit.status === status) && (!rooms || String(unit.rooms) === rooms);
  const onFloor = (blockId: string, floor: number) =>
    units.filter((unit) => unit.blockId === blockId && unit.floor === floor).sort((a, b) => a.entrance - b.entrance || a.unitNumber.localeCompare(b.unitNumber, "ru", { numeric: true }));
  const inBlock = (blockId: string) => units.filter((unit) => unit.blockId === blockId);

  function toPercent(clientX: number, clientY: number): Point {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return [0, 0];
    const clamp = (value: number) => Math.min(100, Math.max(0, Math.round(value * 10) / 10));
    return [clamp(((clientX - rect.left) / rect.width) * 100), clamp(((clientY - rect.top) / rect.height) * 100)];
  }

  function showHover(event: ReactPointerEvent, title: string, list: Unit[]) {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect || event.pointerType !== "mouse") return;
    const free = list.filter((unit) => unit.status === "available");
    const fit = list.filter(matches);
    setHover({ x: event.clientX - rect.left, y: event.clientY - rect.top, title, text: `свободно ${free.length} из ${list.length}${rooms || status ? ` · по фильтру ${fit.length}` : ""}` });
  }

  function onWheel(event: ReactWheelEvent) {
    if (!event.ctrlKey && !event.metaKey && !event.altKey) return;
    event.preventDefault();
    zoomBy(event.deltaY < 0 ? 1.15 : 1 / 1.15);
  }

  function zoomBy(factor: number) {
    setZoom((current) => {
      const scale = Math.min(4, Math.max(1, current.scale * factor));
      if (scale === 1) return { scale: 1, x: 0, y: 0 };
      const box = boxRef.current;
      const cx = (box?.clientWidth ?? 0) / 2;
      const cy = (box?.clientHeight ?? 0) / 2;
      const k = scale / current.scale;
      return { scale, x: cx - (cx - current.x) * k, y: cy - (cy - current.y) * k };
    });
  }

  function onDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (dragVertex || drawing || zoom.scale === 1) return;
    pan.current = { x: event.clientX, y: event.clientY, ox: zoom.x, oy: zoom.y, moved: false };
  }

  function onMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (dragVertex) {
      const point = toPercent(event.clientX, event.clientY);
      setDraft((list) => list.map((shape) => (shape.id === dragVertex.id ? { ...shape, points: shape.points.map((p, i) => (i === dragVertex.index ? point : p)) } : shape)));
      return;
    }
    const start = pan.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) start.moved = true;
    const box = boxRef.current;
    const w = box?.clientWidth ?? 0;
    const h = box?.clientHeight ?? 0;
    setZoom((current) => ({ ...current, x: Math.min(0, Math.max(w - w * current.scale, start.ox + dx)), y: Math.min(0, Math.max(h - h * current.scale, start.oy + dy)) }));
  }

  function onUp() {
    setDragVertex(null);
    window.setTimeout(() => {
      pan.current = null;
    }, 0);
  }

  const wasPan = () => Boolean(pan.current?.moved);

  function startEditing() {
    setDraft((saved ?? view.shapes).map((shape) => ({ ...shape, points: shape.points.map((p) => [...p] as Point) })));
    setSelected(null);
    setDrawing(null);
    setSaveNote("");
    setEditing(true);
  }

  function finishDrawing() {
    if (!drawing || drawing.length < 3) return;
    const block = blocks[0];
    const shape: TwinShape = { id: `shp-${Date.now().toString(36)}`, blockId: block?.id ?? "", points: drawing, floorFrom: 3, floorTo: block?.floors ?? 17 };
    setDraft((list) => [...list, shape]);
    setSelected(shape.id);
    setDrawing(null);
  }

  async function save() {
    try {
      await records.save({ shapes: draft }, view.id);
      setSaveNote("Разметка сохранена.");
      setEditing(false);
    } catch (failure) {
      setSaveNote(failure instanceof Error ? failure.message : "Не удалось сохранить");
    }
  }

  function downloadJson() {
    const blob = new Blob([JSON.stringify({ view: view.id, image: view.src, shapes: draft }, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `twin-${view.id}.json`;
    link.click();
  }

  const selectedShape = draft.find((shape) => shape.id === selected) ?? null;
  const patchSelected = (patch: Partial<TwinShape>) => setDraft((list) => list.map((shape) => (shape.id === selected ? { ...shape, ...patch } : shape)));

  const pickedFloors = pick ? [...new Set(inBlock(pick.blockId).map((unit) => unit.floor))].sort((a, b) => b - a) : [];
  const pickedUnits = pick && pick.floor != null ? onFloor(pick.blockId, pick.floor) : [];

  return (
    <div>
      <PageHeader
        title="Цифровой фасад · Paradise Hall"
        description="Прототип: наведите на блок или этаж, нажмите, чтобы открыть квартиры. Статусы квартир - пример, не данные застройщика."
        actions={
          isDirector ? (
            editing ? (
              <>
                <Button onClick={() => setEditing(false)}>Отмена</Button>
                <Button variant="primary" onClick={save}>
                  Сохранить разметку
                </Button>
              </>
            ) : (
              <Button variant="secondary" onClick={startEditing}>
                Редактор разметки
              </Button>
            )
          ) : null
        }
      />
      <Tabs
        tabs={TWIN_VIEWS.map((item) => ({ id: item.id, label: item.label }))}
        value={view.id}
        onChange={(id) => {
          setViewId(id);
          setEditing(false);
          setZoom({ scale: 1, x: 0, y: 0 });
          setHover(null);
        }}
      />
      <FilterBar>
        <SelectField label="Комнаты" value={rooms} onChange={(event) => setRooms(event.target.value)}>
          <option value="">Все</option>
          <option value="1">1</option>
          <option value="2">2</option>
          <option value="3">3</option>
          <option value="4">4</option>
        </SelectField>
        <SelectField label="Статус" value={status} onChange={(event) => setStatus(event.target.value as "" | UnitStatus)}>
          <option value="">Все</option>
          {RANK.map((item) => (
            <option key={item} value={item}>
              {STATUS_LABEL[item]}
            </option>
          ))}
        </SelectField>
        <label className="flex min-h-11 items-center gap-2 text-[13px] text-ink md:min-h-9">
          <input type="checkbox" className="h-4 w-4 accent-[#2B5ED3]" checked={flats} onChange={(event) => setFlats(event.target.checked)} />
          Квартиры на фасаде
        </label>
      </FilterBar>

      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-secondary" aria-label="Легенда">
        {RANK.map((item) => (
          <span key={item} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3" style={{ background: TINT[item], borderRadius: 2, opacity: 0.8 }} aria-hidden />
            {STATUS_LABEL[item]}
          </span>
        ))}
        <span className="text-muted">Цвет этажа - лучший статус среди квартир по фильтру. Контуры размечены на глаз.</span>
      </div>

      {blocks.length === 0 ? (
        <p className="border border-line bg-surface px-3 py-6 text-center text-[13px] text-secondary" style={{ borderRadius: 6 }}>
          Проект Paradise Hall не найден в данных или скрыт выбором ЖК в меню. Выберите «Все комплексы».
        </p>
      ) : null}

      <div className={editing ? "grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]" : ""}>
        <section className="border border-line bg-canvas p-2" style={{ borderRadius: 6 }}>
          <div className="mb-2 flex items-center gap-1" role="group" aria-label="Масштаб">
            <Button variant="secondary" className="min-w-11" aria-label="Уменьшить" disabled={zoom.scale <= 1} onClick={() => zoomBy(1 / 1.4)}>
              −
            </Button>
            <button type="button" className="num h-11 min-w-14 border border-line bg-surface px-2 text-[13px] text-ink hover:bg-canvas md:h-8" style={{ borderRadius: 6 }} onClick={() => setZoom({ scale: 1, x: 0, y: 0 })} title="Сбросить масштаб">
              {Math.round(zoom.scale * 100)}%
            </button>
            <Button variant="secondary" className="min-w-11" aria-label="Увеличить" disabled={zoom.scale >= 4} onClick={() => zoomBy(1.4)}>
              +
            </Button>
            <span className="ml-2 hidden text-[12px] text-muted sm:inline">Ctrl + колесо - масштаб, перетаскивание - сдвиг.</span>
          </div>
          <div
            ref={boxRef}
            className="relative mx-auto overflow-hidden bg-[#0b0d12] select-none"
            style={{ width: `min(100%, calc(78vh * ${view.width} / ${view.height}))`, aspectRatio: `${view.width} / ${view.height}`, borderRadius: 6, touchAction: zoom.scale > 1 || editing ? "none" : "pan-y" }}
            onWheel={onWheel}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerLeave={() => {
              onUp();
              setHover(null);
            }}
          >
            <div className="absolute inset-0 origin-top-left" style={{ transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})` }}>
              {missing[view.id] ? (
                <div className="grid h-full place-items-center p-6 text-center text-[13px] text-white/80">
                  Рендер не найден. Положите файл {view.src.replace("/twin-private/", "")} в apps/web/public/twin-private/ (папка не в git).
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={view.src} alt={`Paradise Hall · ${view.label}`} className="absolute inset-0 h-full w-full object-cover" draggable={false} onError={() => setMissing((list) => ({ ...list, [view.id]: true }))} />
              )}
              <svg
                ref={svgRef}
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 h-full w-full"
                onClick={(event) => {
                  if (drawing) setDrawing((list) => [...(list ?? []), toPercent(event.clientX, event.clientY)]);
                }}
              >
                {shapes.map((shape) => {
                  const list = inBlock(shape.blockId);
                  const floors = bands(shape);
                  const blockTint = topStatus(list.filter(matches));
                  if (editing) {
                    const active = shape.id === selected;
                    return (
                      <g key={shape.id}>
                        <polygon
                          points={pts(shape.points)}
                          fill={active ? "#2B5ED3" : "#ffffff"}
                          fillOpacity={active ? 0.25 : 0.12}
                          stroke={active ? "#2B5ED3" : "#ffffff"}
                          strokeWidth={1.5}
                          vectorEffect="non-scaling-stroke"
                          className="cursor-pointer"
                          onClick={(event) => {
                            if (drawing) return;
                            event.stopPropagation();
                            setSelected(shape.id);
                          }}
                        />
                        {floors.map((band) => (
                          <line key={band.floor} x1={band.l1[0]} y1={band.l1[1]} x2={band.r1[0]} y2={band.r1[1]} stroke="#ffffff" strokeOpacity={0.35} strokeWidth={0.6} vectorEffect="non-scaling-stroke" pointerEvents="none" />
                        ))}
                      </g>
                    );
                  }
                  if (!floors.length) {
                    return (
                      <polygon
                        key={shape.id}
                        points={pts(shape.points)}
                        fill={blockTint ? TINT[blockTint] : "#64748b"}
                        fillOpacity={0.3}
                        stroke="#ffffff"
                        strokeOpacity={0.7}
                        strokeWidth={1}
                        vectorEffect="non-scaling-stroke"
                        className="cursor-pointer motion-safe:transition-[fill-opacity] motion-safe:duration-150 hover:fill-opacity-60"
                        onPointerMove={(event) => showHover(event, blockName(shape.blockId), list)}
                        onClick={() => !wasPan() && setPick({ blockId: shape.blockId, floor: null })}
                      />
                    );
                  }
                  return (
                    <g key={shape.id}>
                      {floors.map((band) => {
                        const floorUnits = onFloor(shape.blockId, band.floor);
                        const tint = topStatus(floorUnits.filter(matches));
                        const title = `${blockName(shape.blockId)} · этаж ${band.floor}`;
                        if (flats && floorUnits.length) {
                          return floorUnits.map((unit, index) => (
                            <polygon
                              key={unit.id}
                              points={pts(cell(band, index, floorUnits.length))}
                              fill={TINT[unit.status]}
                              fillOpacity={matches(unit) ? 0.5 : 0.08}
                              stroke="#ffffff"
                              strokeOpacity={0.5}
                              strokeWidth={0.5}
                              vectorEffect="non-scaling-stroke"
                              className="cursor-pointer motion-safe:transition-[fill-opacity] motion-safe:duration-150 hover:fill-opacity-80"
                              onPointerMove={(event) => {
                                const rect = boxRef.current?.getBoundingClientRect();
                                if (!rect || event.pointerType !== "mouse") return;
                                setHover({ x: event.clientX - rect.left, y: event.clientY - rect.top, title: `${title} · кв. ${unit.unitNumber}`, text: `${STATUS_LABEL[unit.status]} · ${unit.rooms} комн. · ${formatArea(unit.areaSqm)}` });
                              }}
                              onClick={() => !wasPan() && setUnitId(unit.id)}
                            />
                          ));
                        }
                        return (
                          <polygon
                            key={band.floor}
                            points={pts([band.l0, band.r0, band.r1, band.l1])}
                            fill={tint ? TINT[tint] : "#64748b"}
                            fillOpacity={tint ? 0.32 : 0.12}
                            stroke="#ffffff"
                            strokeOpacity={0.45}
                            strokeWidth={0.5}
                            vectorEffect="non-scaling-stroke"
                            className="cursor-pointer motion-safe:transition-[fill-opacity] motion-safe:duration-150 hover:fill-opacity-70"
                            onPointerMove={(event) => showHover(event, title, floorUnits)}
                            onClick={() => !wasPan() && setPick({ blockId: shape.blockId, floor: band.floor })}
                          />
                        );
                      })}
                    </g>
                  );
                })}
                {editing && selectedShape
                  ? selectedShape.points.map((point, index) => (
                      <circle
                        key={index}
                        cx={point[0]}
                        cy={point[1]}
                        r={1.1}
                        fill="#ffffff"
                        stroke="#2B5ED3"
                        strokeWidth={2}
                        vectorEffect="non-scaling-stroke"
                        className="cursor-move"
                        style={{ touchAction: "none" }}
                        onPointerDown={(event) => {
                          event.stopPropagation();
                          setDragVertex({ id: selectedShape.id, index });
                        }}
                      />
                    ))
                  : null}
                {drawing ? (
                  <>
                    <polyline points={pts(drawing)} fill="none" stroke="#facc15" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                    {drawing.map((point, index) => (
                      <circle key={index} cx={point[0]} cy={point[1]} r={0.8} fill="#facc15" />
                    ))}
                  </>
                ) : null}
              </svg>
            </div>
            {hover && !editing ? (
              <div
                className="pointer-events-none absolute z-10 max-w-[240px] border border-line bg-surface px-2 py-1.5 text-[12px] shadow-sm"
                style={{ left: Math.min(hover.x + 14, (boxRef.current?.clientWidth ?? 300) - 200), top: hover.y + 14, borderRadius: 6 }}
                role="status"
              >
                <div className="font-medium text-ink">{hover.title}</div>
                <div className="text-secondary">{hover.text}</div>
              </div>
            ) : null}
          </div>
          <p className="mt-2 text-[12px] text-muted">Рендер застройщика (Instagram Paradise Hall), только для показа прототипа. Квартиры на фасаде нарезаны поровну по этажу и не совпадают с реальными планировками.</p>
          {saveNote ? <p className="mt-1 text-[12px] text-secondary" role="status">{saveNote}</p> : null}
        </section>

        {editing ? (
          <aside className="grid content-start gap-2 border border-line bg-surface p-3 text-[13px]" style={{ borderRadius: 6 }} aria-label="Редактор разметки">
            <h2 className="text-[14px] font-semibold text-ink">Разметка · {view.label}</h2>
            <p className="text-[12px] leading-4 text-muted">Выберите контур и тяните точки. Новый контур: «Рисовать», щелчки по углам, затем «Замкнуть». Для этажей нужен контур из 4 точек: верх-лево, верх-право, низ-право, низ-лево.</p>
            {drawing ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" disabled={drawing.length < 3} onClick={finishDrawing}>
                  Замкнуть ({drawing.length})
                </Button>
                <Button onClick={() => setDrawing(null)}>Отмена</Button>
              </div>
            ) : (
              <Button
                variant="secondary"
                onClick={() => {
                  setSelected(null);
                  setDrawing([]);
                }}
              >
                Рисовать контур
              </Button>
            )}
            <div className="grid gap-1">
              {draft.map((shape) => (
                <button
                  key={shape.id}
                  type="button"
                  onClick={() => setSelected(shape.id)}
                  className={`flex min-h-11 items-center justify-between border px-2 text-left md:min-h-8 ${shape.id === selected ? "border-navy bg-tint" : "border-line hover:bg-canvas"}`}
                  style={{ borderRadius: 4 }}
                >
                  <span>{blockName(shape.blockId)}</span>
                  <span className="num text-[12px] text-secondary">
                    {shape.points.length} т. · эт. {shape.floorFrom}-{shape.floorTo}
                  </span>
                </button>
              ))}
            </div>
            {selectedShape ? (
              <div className="grid gap-2 border-t border-line pt-2">
                <SelectField label="Блок" value={selectedShape.blockId} onChange={(event) => patchSelected({ blockId: event.target.value })}>
                  {blocks.map((block) => (
                    <option key={block.id} value={block.id}>
                      {block.name}
                    </option>
                  ))}
                </SelectField>
                <div className="grid grid-cols-2 gap-2">
                  <TextField label="Этаж с" type="number" value={String(selectedShape.floorFrom)} onChange={(event) => patchSelected({ floorFrom: Number(event.target.value) || 1 })} />
                  <TextField label="Этаж по" type="number" value={String(selectedShape.floorTo)} onChange={(event) => patchSelected({ floorTo: Number(event.target.value) || 1 })} />
                </div>
                <Button
                  onClick={() => {
                    setDraft((list) => list.filter((shape) => shape.id !== selectedShape.id));
                    setSelected(null);
                  }}
                >
                  Удалить контур
                </Button>
              </div>
            ) : null}
            <div className="grid gap-2 border-t border-line pt-2">
              <Button onClick={() => setDraft(view.shapes.map((shape) => ({ ...shape, points: shape.points.map((p) => [...p] as Point) })))}>Вернуть начальную разметку</Button>
              <Button onClick={downloadJson}>Скачать JSON</Button>
            </div>
          </aside>
        ) : null}
      </div>

      <Modal
        open={Boolean(pick)}
        title={pick ? `${blockName(pick.blockId)}${pick.floor != null ? ` · этаж ${pick.floor}` : ""}` : ""}
        onClose={() => setPick(null)}
        footer={
          <>
            {pick?.floor != null ? <Button onClick={() => setPick({ blockId: pick.blockId, floor: null })}>Все этажи</Button> : null}
            <Button onClick={() => setPick(null)}>Закрыть</Button>
          </>
        }
      >
        <p className="mb-2 text-[12px] text-muted">Статусы и номера - пример для прототипа. Цена договорная.</p>
        {pick && pick.floor == null ? (
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {pickedFloors.map((floor) => {
              const list = onFloor(pick.blockId, floor);
              const free = list.filter((unit) => unit.status === "available").length;
              return (
                <button key={floor} type="button" onClick={() => setPick({ blockId: pick.blockId, floor })} className="min-h-11 border border-line px-2 py-1 text-left hover:bg-canvas" style={{ borderRadius: 4 }}>
                  <div className="num text-[13px] font-medium text-ink">{floor} эт.</div>
                  <div className="num text-[11px] text-secondary">своб. {free}</div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {pickedUnits.map((unit) => (
              <button
                key={unit.id}
                type="button"
                onClick={() => {
                  setPick(null);
                  setUnitId(unit.id);
                }}
                className={`min-h-11 border px-2 py-1.5 text-left hover:bg-canvas ${matches(unit) ? "" : "opacity-40"}`}
                style={{ borderRadius: 4, borderColor: TINT[unit.status], boxShadow: `inset 3px 0 0 ${TINT[unit.status]}` }}
              >
                <div className="num text-[13px] font-medium text-ink">кв. {unit.unitNumber}</div>
                <div className="text-[11px] text-secondary">
                  {unit.rooms} комн. · {formatArea(unit.areaSqm)}
                </div>
                <div className="text-[11px]" style={{ color: TINT[unit.status] }}>
                  {STATUS_LABEL[unit.status]}
                </div>
              </button>
            ))}
          </div>
        )}
      </Modal>
      <UnitDialog unitId={unitId} present={false} onClose={() => setUnitId(null)} />
    </div>
  );
}
