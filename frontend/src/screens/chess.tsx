"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { clientById, currentRate, currentStageOf, formatArea, formatMoney, unitTotal, type Unit, type UnitStatus } from "@wedom/shared";
import { Button, DataTable, FileField, PageHeader, Select, SelectField, STATUS_LABEL, TextField, type DataColumn } from "@wedom/ui";
import { Icon, type PhName } from "@/components/icons/icon";
import { useAppState, useActions } from "@/lib/app-state";
import { useJump } from "@/lib/find-param";
import { useCan } from "@/lib/permissions";
import { getScope, setScope, subscribeScope } from "@/lib/project-scope";
import { prepareFacadeImage } from "@/lib/facade-image";
import { ChessFacade } from "@/features/sales/chess-facade";
import {
  DEFAULT_FACADE_FIT,
  clampFacadeFit,
  isDefaultFacadeFit,
  parseFacadeFit,
  percentLabel,
  type FacadeFit,
} from "@/features/sales/facade-fit";
import { FloorPlan } from "@/features/sales/floor-plan";
import { ChessGrid, ChessLegend, StatusLegend, countByStatus } from "@/features/sales/chess-grid";
import { StatusTag } from "@/features/sales/status-tag";
import { unitRoomsLabel } from "@/features/sales/labels";
import { UnitDialog } from "@/features/sales/unit-dialog";

type Kind = "" | "1" | "2" | "3" | "4" | "commercial" | "parking" | "storage";
const KIND_LABEL: Record<Exclude<Kind, "">, string> = {
  "1": "1 ком.",
  "2": "2 ком.",
  "3": "3 ком.",
  "4": "4+ ком.",
  commercial: "Коммерция",
  parking: "Паркинг",
  storage: "Кладовая",
};
const KIND_ORDER = Object.keys(KIND_LABEL) as Exclude<Kind, "">[];

const VIEWS: { id: string; label: string; icon: PhName }[] = [
  { id: "grid", label: "Шахматка", icon: "grid-four" },
  { id: "list", label: "Список", icon: "list-bullets" },
  { id: "facade", label: "Фасад", icon: "buildings" },
  { id: "plan", label: "План этажа", icon: "blueprint" },
];

function kindOf(unit: Unit): Exclude<Kind, ""> | null {
  if (unit.category === "commercial" || unit.category === "parking" || unit.category === "storage") return unit.category;
  if (unit.rooms <= 0) return null;
  return unit.rooms >= 4 ? "4" : (String(unit.rooms) as "1" | "2" | "3");
}

const parseNumber = (text: string) => {
  const value = Number(text.trim().replace(/\s/g, "").replace(",", "."));
  return text.trim() !== "" && Number.isFinite(value) ? value : null;
};

export default function ChessPage() {
  const state = useAppState();
  const actions = useActions();
  const canFacade = useCan("projects").edit;
  const [mode, setMode] = useState("grid");
  const [full, setFull] = useState(false);
  // Комплекс доски следует за выбором в шапке: «Все комплексы» наверху и «ЖК Навбахор» на доске больше не расходятся.
  const [projectId, setProjectId] = useState(() => getScope() || "prj-park");
  const [blockId, setBlockId] = useState("blk-park-a");
  const [kind, setKind] = useState<Kind>("");
  const [statuses, setStatuses] = useState<UnitStatus[]>([]);
  const [search, setSearch] = useState("");
  const [areaFrom, setAreaFrom] = useState("");
  const [areaTo, setAreaTo] = useState("");
  const [priceFrom, setPriceFrom] = useState("");
  const [priceTo, setPriceTo] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [floor, setFloor] = useState<number | null>(null);
  const [unitId, setUnitId] = useState<string | null>(null);
  const [facadeError, setFacadeError] = useState("");
  const [facadeBusy, setFacadeBusy] = useState(false);
  const [fitOpen, setFitOpen] = useState(false);
  const [fitDraft, setFitDraft] = useState<FacadeFit>(DEFAULT_FACADE_FIT);
  const [fitBusy, setFitBusy] = useState(false);
  const [fitError, setFitError] = useState("");
  const fitAfterUpload = useRef<string | null>(null);

  // A Ctrl+K hit on a flat names the ЖК and блок it stands in, and this board shows one pair at a time.
  // A hit on the complex itself carries no term: then the board must drop the old filter, otherwise the
  // person opens «Навруз-10» and sees the number of a flat they searched a minute ago.
  const jump = useJump();
  useEffect(() => {
    if (jump.projectId) {
      setProjectId(jump.projectId);
      if (jump.blockId) setBlockId(jump.blockId);
      setFloor(null);
      if (!jump.find) setSearch("");
    }
    if (jump.find) setSearch(jump.find);
  }, [jump]);

  const project = state.projects.find((item) => item.id === projectId) ?? state.projects[0];
  const blocks = state.blocks.filter((item) => item.projectId === (project?.id ?? projectId));
  const block = blocks.find((item) => item.id === blockId) ?? blocks[0];

  const clientNames = useMemo(() => {
    const map = new Map<string, string>();
    // Клиент помещения — по действующему договору или по брони; расторгнутый договор помещение уже не держит.
    for (const contract of state.contracts) {
      if (contract.status === "terminated") continue;
      const name = clientById(state, contract.clientId)?.fullName;
      if (!name) continue;
      const prev = map.get(contract.unitId);
      map.set(contract.unitId, prev ? `${prev} ${name}` : name);
    }
    for (const unit of state.units) {
      if (unit.status !== "reserved" || !unit.reservedClientId || map.has(unit.id)) continue;
      const name = clientById(state, unit.reservedClientId)?.fullName;
      if (name) map.set(unit.id, `${name} (бронь)`);
    }
    return map;
  }, [state]);

  // Сколько свободно в каждом блоке: выбрать блок можно, не открывая его.
  const freeByBlock = useMemo(() => {
    const byBlock = new Map<string, number>();
    for (const unit of state.units) if (unit.status === "available") byBlock.set(unit.blockId, (byBlock.get(unit.blockId) ?? 0) + 1);
    return byBlock;
  }, [state.units]);

  const blockUnits = useMemo(() => (block ? state.units.filter((unit) => unit.blockId === block.id) : []), [state.units, block]);
  const counts = useMemo(() => countByStatus(blockUnits), [blockUnits]);
  const kinds = useMemo(() => {
    const present = new Set(blockUnits.map(kindOf));
    return KIND_ORDER.filter((item) => present.has(item));
  }, [blockUnits]);
  // В одном блоке бывают помещения в сомони и в долларах (паркинг, коммерция): фильтр цены считает в валюте большинства.
  const rate = currentRate(state)?.buyUsdToTjs ?? null;
  const mainCurrency = blockUnits.filter((unit) => unit.currency === "TJS").length > blockUnits.length / 2 ? "TJS" : "USD";
  const currency = mainCurrency === "TJS" ? "с." : "$";
  const totalInMain = (unit: Unit) => {
    const total = unitTotal(unit);
    if (unit.currency === mainCurrency || !rate) return total;
    return mainCurrency === "USD" ? total / rate : total * rate;
  };

  const needle = search.trim().toLocaleLowerCase("ru");
  const aFrom = parseNumber(areaFrom);
  const aTo = parseNumber(areaTo);
  const pFrom = parseNumber(priceFrom);
  const pTo = parseNumber(priceTo);
  const rangeCount = [aFrom, aTo, pFrom, pTo].filter((value) => value !== null).length;
  const filtered = statuses.length > 0 || kind !== "" || needle !== "" || floor !== null || rangeCount > 0;

  // Совпавшие помещения: сетка приглушает остальные, список показывает только их.
  const matched = useMemo(() => {
    if (!filtered) return blockUnits;
    return blockUnits.filter((unit) => {
      if (floor !== null && unit.floor !== floor) return false;
      if (statuses.length && !statuses.includes(unit.status)) return false;
      if (kind && kindOf(unit) !== kind) return false;
      if (aFrom !== null && unit.areaSqm < aFrom) return false;
      if (aTo !== null && unit.areaSqm > aTo) return false;
      const total = totalInMain(unit);
      if (pFrom !== null && total < pFrom) return false;
      if (pTo !== null && total > pTo) return false;
      if (!needle) return true;
      return `${unit.unitNumber} ${clientNames.get(unit.id) ?? ""}`.toLocaleLowerCase("ru").includes(needle);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockUnits, filtered, floor, statuses, kind, aFrom, aTo, pFrom, pTo, needle, clientNames, mainCurrency, rate]);
  const matchSet = useMemo(() => (filtered ? new Set(matched.map((unit) => unit.id)) : null), [filtered, matched]);

  const savedFit = useMemo(() => parseFacadeFit(block?.facadeImageUrl ?? null), [block?.facadeImageUrl]);
  const fitDirty = Math.abs(fitDraft.top - savedFit.top) > 0.0005 || Math.abs(fitDraft.bottom - savedFit.bottom) > 0.0005;

  useEffect(() => {
    if (!full) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !unitId) setFull(false);
    };
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [full, unitId]);

  useEffect(() => {
    setFacadeError("");
  }, [block?.id]);

  useEffect(() => {
    const open = fitAfterUpload.current === block?.id;
    fitAfterUpload.current = null;
    setFitDraft(parseFacadeFit(block?.facadeImageUrl ?? null));
    setFitOpen(Boolean(open && block?.facadeImageUrl));
    setFitError("");
  }, [block?.id, block?.facadeImageUrl]);

  useEffect(
    () =>
      subscribeScope(() => {
        const scoped = getScope();
        if (!scoped) return;
        setProjectId(scoped);
        setBlockId(state.blocks.find((item) => item.projectId === scoped)?.id ?? "");
        setFloor(null);
      }),
    [state.blocks],
  );

  function pickProject(next: string) {
    setProjectId(next);
    // Выбор на доске переключает и комплекс в шапке, если там уже выбран один комплекс.
    if (getScope() && getScope() !== next) setScope(next);
    const first = state.blocks.find((item) => item.projectId === next);
    setBlockId(first?.id ?? "");
    setFloor(null);
    setKind("");
  }

  function pickFloor(next: number) {
    setFloor((current) => (current === next ? null : next));
    setMode("grid");
  }

  async function onFacadeFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !block || facadeBusy) return;
    const targetBlockId = block.id;
    setFacadeError("");
    setFacadeBusy(true);
    fitAfterUpload.current = targetBlockId;
    try {
      const prepared = await prepareFacadeImage(file);
      if ("error" in prepared) {
        fitAfterUpload.current = null;
        setFacadeError(prepared.error);
        return;
      }
      const result = await actions.setFacadeImage(targetBlockId, prepared.dataUrl);
      if (!result.ok) {
        fitAfterUpload.current = null;
        setFacadeError(result.reason);
      }
    } finally {
      setFacadeBusy(false);
    }
  }

  async function clearFacade() {
    if (!block) return;
    const result = await actions.setFacadeImage(block.id, null);
    setFacadeError(result.ok ? "" : result.reason);
  }

  function setFitEdge(edge: "top" | "bottom", percent: number) {
    setFitDraft((current) => clampFacadeFit({ ...current, [edge]: percent / 100 }));
  }

  async function saveFit() {
    if (!block || fitBusy) return;
    setFitBusy(true);
    setFitError("");
    const result = await actions.setFacadeFit(block.id, fitDraft);
    setFitBusy(false);
    if (!result.ok) {
      setFitError(result.reason);
      return;
    }
    setFitOpen(false);
  }

  function resetFilters() {
    setStatuses([]);
    setKind("");
    setSearch("");
    setFloor(null);
    setAreaFrom("");
    setAreaTo("");
    setPriceFrom("");
    setPriceTo("");
  }

  function toggleStatus(status: UnitStatus) {
    setStatuses((current) => (current.includes(status) ? current.filter((item) => item !== status) : [...current, status]));
  }

  // Видны только включённые фильтры: каждый снимается крестиком.
  const chips: { key: string; label: string; clear: () => void }[] = [
    ...statuses.map((status) => ({ key: `s-${status}`, label: STATUS_LABEL[status], clear: () => toggleStatus(status) })),
    ...(kind ? [{ key: "kind", label: KIND_LABEL[kind], clear: () => setKind("") }] : []),
    ...(floor !== null ? [{ key: "floor", label: `Этаж ${floor}`, clear: () => setFloor(null) }] : []),
    ...(aFrom !== null || aTo !== null ? [{ key: "area", label: `Площадь ${aFrom ?? "…"}–${aTo ?? "…"} м²`, clear: () => { setAreaFrom(""); setAreaTo(""); } }] : []),
    ...(pFrom !== null || pTo !== null ? [{ key: "price", label: `Стоимость ${pFrom ?? "…"}–${pTo ?? "…"} ${currency}`, clear: () => { setPriceFrom(""); setPriceTo(""); } }] : []),
    ...(needle ? [{ key: "q", label: `«${search.trim()}»`, clear: () => setSearch("") }] : []),
  ];
  const panelCount = (kind ? 1 : 0) + rangeCount;

  const listColumns = useMemo<DataColumn<Unit>[]>(
    () => [
      { id: "no", header: "№", cell: (unit) => <span className="font-semibold">{unit.unitNumber}</span>, sortValue: (unit) => unit.unitNumber, exportValue: (unit) => unit.unitNumber },
      { id: "entrance", header: "Подъезд", cell: (unit) => <span className="num">{unit.entrance}</span>, sortValue: (unit) => unit.entrance, numeric: true },
      { id: "floor", header: "Этаж", cell: (unit) => <span className="num">{unit.floor}</span>, sortValue: (unit) => unit.floor, numeric: true },
      { id: "type", header: "Тип", cell: (unit) => unitRoomsLabel(unit), sortValue: (unit) => unitRoomsLabel(unit) },
      { id: "area", header: "Площадь", cell: (unit) => formatArea(unit.areaSqm), sortValue: (unit) => unit.areaSqm, numeric: true },
      { id: "sqm", header: "Цена за м²", cell: (unit) => formatMoney(unit.pricePerSqm, unit.currency), sortValue: (unit) => unit.pricePerSqm, numeric: true },
      { id: "total", header: "Стоимость", cell: (unit) => <span className="font-semibold">{formatMoney(unitTotal(unit), unit.currency)}</span>, sortValue: (unit) => unitTotal(unit), numeric: true },
      { id: "status", header: "Статус", cell: (unit) => <StatusTag status={unit.status} />, sortValue: (unit) => STATUS_LABEL[unit.status], exportValue: (unit) => STATUS_LABEL[unit.status] },
      { id: "client", header: "Клиент", cell: (unit) => clientNames.get(unit.id) ?? "—", sortValue: (unit) => clientNames.get(unit.id) ?? "" },
    ],
    [clientNames],
  );

  const showFilters = (mode === "grid" || mode === "list") && !full;
  const title = `${project?.name ?? "ЖК"} · ${block?.name ?? "Блок"}`;

  return (
    <div>
      <PageHeader
        title="Шахматка и фасад"
        actions={
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <div className="min-w-0 flex-1 sm:w-56 sm:flex-none">
              <Select aria-label="Жилой комплекс" value={project?.id ?? ""} onChange={(event) => pickProject(event.target.value)}>
                {state.projects.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </div>
            <Button aria-label="Во весь экран" onClick={() => setFull(true)}>
              <Icon name="arrows-out-simple" size={16} />
              <span className="hidden sm:inline">Во весь экран</span>
            </Button>
          </div>
        }
      />

      <div className="chess-tabs" role="group" aria-label="Вид шахматки">
        {VIEWS.map((view) => (
          <button key={view.id} type="button" className="chess-tab" aria-pressed={mode === view.id} onClick={() => setMode(view.id)}>
            <Icon name={view.icon} size={18} weight={mode === view.id ? "duotone" : "regular"} />
            <span className="erp-steady" data-label={view.label}>{view.label}</span>
          </button>
        ))}
      </div>

      {/* Один блок — выбирать нечего: плашка занимала строку над шахматкой, имя блока уходит в строку поиска ниже. */}
      {blocks.length > 1 ? (
      <div className="chess-bpills" role="group" aria-label="Блок">
        {blocks.map((item) => (
          <button
            key={item.id}
            type="button"
            className="chess-bpill"
            aria-pressed={item.id === block?.id}
            aria-label={`${item.name}, свободно ${freeByBlock.get(item.id) ?? 0}`}
            onClick={() => {
              setBlockId(item.id);
              setFloor(null);
              setKind("");
            }}
          >
            {item.name}
            <span className="num">{freeByBlock.get(item.id) ?? 0}</span>
          </button>
        ))}
      </div>
      ) : null}

      {showFilters ? (
        <>
          <div className="chess-toolbar">
            {/* Легенда по статусам уже считает помещения (в сумме их всё число), поэтому отдельное «Помещений: N» не нужно:
                строка поиска и легенда стоят в одном ряду и шахматка начинается на ~50 px выше — десять этажей помещаются на 768 px. */}
            {filtered || blocks.length <= 1 ? (
              <p className="chess-found" role="status" aria-live="polite">
                {filtered ? (
                  <>
                    Найдено <b className="num">{matched.length}</b> <span>из</span> <span className="num">{blockUnits.length}</span>
                  </>
                ) : (
                  <>
                    <b>{block?.name}</b> <span>·</span> <span className="num">{blockUnits.length}</span> <span>помещ.</span>
                  </>
                )}
              </p>
            ) : null}
            {chips.length > 0 ? (
            <div className="chess-active">
              {chips.map((chip) => (
                <span key={chip.key} className="chess-pill">
                  {chip.label}
                  <button type="button" aria-label={`Убрать: ${chip.label}`} onClick={chip.clear}>
                    <Icon name="x" size={12} />
                  </button>
                </span>
              ))}
              <button type="button" className="chess-clear" onClick={resetFilters}>
                Очистить
              </button>
            </div>
            ) : null}
            <ChessLegend counts={counts} active={statuses} onToggle={toggleStatus} />
            {/* Поиск и «Фильтры» — одна группа: при переносе строки они уходят вниз вместе, а не кнопка в одиночку. */}
            <div className="chess-find">
              <label className="chess-search">
                <Icon name="magnifying-glass" size={15} />
                <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Номер или ФИО" aria-label="Поиск по номеру или ФИО" />
              </label>
              <Button variant="secondary" aria-expanded={panelOpen} onClick={() => setPanelOpen((value) => !value)}>
                <Icon name="sliders-horizontal" size={16} />
                Фильтры
                {panelCount > 0 ? <span className="chess-filter-dot" aria-label={`Выбрано: ${panelCount}`} /> : null}
              </Button>
            </div>
          </div>
          {panelOpen ? (
            <div className="chess-box">
              {kinds.length > 1 ? (
                <div>
                  <span className="chess-box-label">Комнаты и тип</span>
                  <div className="chess-group" role="group" aria-label="Тип помещения">
                    {kinds.map((item) => (
                      <button key={item} type="button" className="chess-chip" aria-pressed={kind === item} onClick={() => setKind(kind === item ? "" : item)}>
                        <span className="erp-steady" data-label={KIND_LABEL[item]}>{KIND_LABEL[item]}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-3 md:max-w-3xl md:grid-cols-4">
                <TextField label="Площадь от, м²" inputMode="decimal" value={areaFrom} onChange={(event) => setAreaFrom(event.target.value)} />
                <TextField label="Площадь до, м²" inputMode="decimal" value={areaTo} onChange={(event) => setAreaTo(event.target.value)} />
                <TextField label={`Стоимость от, ${currency}`} inputMode="decimal" value={priceFrom} onChange={(event) => setPriceFrom(event.target.value)} />
                <TextField label={`Стоимость до, ${currency}`} inputMode="decimal" value={priceTo} onChange={(event) => setPriceTo(event.target.value)} />
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {mode === "plan" && block ? (
        <section className="chess-panel">
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <SelectField label="Этаж" value={String(floor ?? 1)} onChange={(event) => setFloor(Number(event.target.value))}>
              {Array.from({ length: block.floors }, (_, index) => block.floors - index).map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </SelectField>
          </div>
          <StatusLegend />
          <FloorPlan units={blockUnits} floor={floor ?? 1} onSelect={setUnitId} />
        </section>
      ) : mode === "facade" && block ? (
        <section className="chess-panel">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="wedom-block-title">
              {project?.name} · {block.name}
            </h2>
            <p className="text-[12px] text-secondary">
              <>
                <span className="num">{block.floors}</span> эт. · <span className="num">{block.entrances}</span> под. ·{" "}
              </>
              {currentStageOf(state, block)} · готовность <span className="num">{block.readinessPct}%</span>
              {block.delayDays > 0 ? (
                <>
                  {" "}
                  · отставание <span className="num">{block.delayDays}</span> дн.
                </>
              ) : null}
            </p>
          </div>
          {canFacade ? (
            <>
              <div className="mb-3 flex flex-wrap items-end gap-2">
                <FileField
                  className="w-64"
                  label="Рендер фасада"
                  text={facadeBusy ? "Готовлю изображение…" : "Выбрать рендер"}
                  accept="image/webp,image/png,image/jpeg"
                  disabled={facadeBusy}
                  onChange={onFacadeFile}
                />
                <Button variant="secondary" onClick={clearFacade} disabled={facadeBusy || !block?.facadeImageUrl} title={block?.facadeImageUrl ? undefined : "Рендер не загружен"}>
                  Убрать рендер
                </Button>
              </div>
              <p className="mb-2 text-[12px] leading-4 text-muted">
                PNG, JPEG или WebP — большой файл уменьшится, пропорции макета сохранятся.
              </p>
            </>
          ) : null}
          {facadeBusy ? (
            <p className="mb-2 text-[12px] text-secondary" role="status" aria-live="polite">
              Уменьшаю изображение перед загрузкой…
            </p>
          ) : null}
          {facadeError ? (
            <p className="mb-2 text-[12px] text-bad-ink" role="alert">
              {facadeError}
            </p>
          ) : null}
          <ChessFacade
            floors={block.floors}
            entrances={block.entrances}
            units={blockUnits}
            activeFloor={floor}
            onPickFloor={pickFloor}
            facadeImageUrl={block.facadeImageUrl}
            fit={fitDraft}
            editing={fitOpen}
            containPhoto
            onFitChange={setFitDraft}
          />
          {canFacade && block.facadeImageUrl ? (
            <div className="mt-3 border-t border-line pt-3">
              {fitOpen ? (
                <div className="grid gap-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="wedom-group-title">Разметка этажей</h3>
                    <p className="text-[12px] text-secondary">
                      <span className="num">{block.floors}</span> эт. · линии делят кадр равномерно
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1 text-[12px] text-secondary">
                      <span className="flex items-center justify-between gap-2">
                        <span>Верх здания</span>
                        <span className="num text-ink">{percentLabel(fitDraft.top)}</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={45}
                        step={0.5}
                        value={Math.round(fitDraft.top * 1000) / 10}
                        onChange={(event) => setFitEdge("top", Number(event.target.value))}
                        className="h-11 w-full cursor-pointer md:h-8"
                        style={{ accentColor: "var(--color-terra)" }}
                        aria-label="Верхняя граница здания"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] text-secondary">
                      <span className="flex items-center justify-between gap-2">
                        <span>Низ здания</span>
                        <span className="num text-ink">{percentLabel(fitDraft.bottom)}</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={45}
                        step={0.5}
                        value={Math.round(fitDraft.bottom * 1000) / 10}
                        onChange={(event) => setFitEdge("bottom", Number(event.target.value))}
                        className="h-11 w-full cursor-pointer md:h-8"
                        style={{ accentColor: "var(--color-terra)" }}
                        aria-label="Нижняя граница здания"
                      />
                    </label>
                  </div>
                  <p className="text-[12px] leading-5 text-secondary">
                    Потяните оранжевые линии на фото или ползунки: верх — по крыше, низ — по земле.{" "}
                    <span className="num">{block.floors}</span> этажей разделятся равномерно, и нажатие на этаж откроет его в сетке.
                  </p>
                  {fitError ? (
                    <p className="text-[12px] text-bad-ink" role="alert">
                      {fitError}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <Button variant="primary" disabled={fitBusy || !fitDirty} onClick={saveFit}>
                      {fitBusy ? "Сохраняю…" : "Сохранить разметку"}
                    </Button>
                    <Button
                      disabled={fitBusy}
                      onClick={() => {
                        setFitDraft(savedFit);
                        setFitOpen(false);
                        setFitError("");
                      }}
                    >
                      Отмена
                    </Button>
                    <Button variant="secondary" disabled={fitBusy || isDefaultFacadeFit(fitDraft)} onClick={() => setFitDraft(DEFAULT_FACADE_FIT)}>
                      Сбросить
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[12px] leading-5 text-secondary">
                    {isDefaultFacadeFit(savedFit) ? (
                      <>Этажи пока делят весь кадр. Разметьте крышу и землю, чтобы линии совпали с этажами на макете.</>
                    ) : (
                      <>
                        Верх <span className="num text-ink">{percentLabel(savedFit.top)}</span> · низ{" "}
                        <span className="num text-ink">{percentLabel(savedFit.bottom)}</span> ·{" "}
                        <span className="num text-ink">{block.floors}</span> эт.
                      </>
                    )}
                  </p>
                  <Button variant="secondary" onClick={() => setFitOpen(true)}>
                    Разметить этажи
                  </Button>
                </div>
              )}
            </div>
          ) : null}
        </section>
      ) : mode === "list" ? (
        <DataTable
          rows={matched}
          columns={listColumns}
          getRowId={(unit) => unit.id}
          onRowClick={(unit) => setUnitId(unit.id)}
          search={false}
          columnPicker={false}
          exportName="shakhmatka"
          empty="Нет помещений по фильтру"
        />
      ) : (
        <section className="chess-panel">
          {filtered && matched.length === 0 ? (
            <p className="mb-3 rounded-ctl bg-subtle px-3 py-2 text-[13px] text-secondary" role="status">
              Ничего не подходит. Снимите часть фильтров или нажмите «Очистить».
            </p>
          ) : null}
          <ChessGrid units={blockUnits} matches={matchSet} present={false} floor={floor} onPickFloor={pickFloor} onSelect={setUnitId} />
        </section>
      )}

      {full ? (
        <div className="fixed inset-0 z-40 overflow-auto bg-canvas" role="region" aria-label="Показ шахматки">
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3">
            <div>
              <h2 className="wedom-block-title">Шахматка · показ</h2>
              <p className="text-[12px] text-secondary">
                {title}
                {floor != null ? (
                  <>
                    {" "}
                    · этаж <span className="num">{floor}</span>
                  </>
                ) : null}
                . Цены и долги скрыты.
              </p>
            </div>
            <Button variant="secondary" autoFocus onClick={() => setFull(false)}>
              Закрыть показ
            </Button>
          </div>
          <div className="p-4">
            <StatusLegend />
            <ChessGrid units={blockUnits} matches={matchSet} present large floor={floor} onPickFloor={pickFloor} onSelect={setUnitId} />
          </div>
        </div>
      ) : null}
      <UnitDialog unitId={unitId} present={full} onClose={() => setUnitId(null)} />
    </div>
  );
}
