"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { clientById, type UnitStatus } from "@wedom/shared";
import { Button, FileField, KpiGrid, PageHeader, SelectField, STATUS_LABEL, Tabs, TextField } from "@wedom/ui";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { formatStatInt, usePublishHeaderStats } from "@/lib/header-stats";
import { useDataMode } from "@/lib/data-mode";
import { useJump } from "@/lib/find-param";
import { useCan } from "@/lib/permissions";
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
import { ChessGrid, StatusLegend } from "@/features/sales/chess-grid";
import { UnitDialog } from "@/features/sales/unit-dialog";

export default function ChessPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const canFacade = useCan("projects").edit;
  const live = useDataMode() === "live";
  const [mode, setMode] = useState("grid");
  const [full, setFull] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [projectId, setProjectId] = useState("prj-park");
  const [blockId, setBlockId] = useState("blk-park-a");
  const [rooms, setRooms] = useState<"" | "1" | "2" | "3" | "commercial">("");
  const [status, setStatus] = useState<"" | UnitStatus>("");
  const [search, setSearch] = useState("");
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
    if (!live) return;
    if (jump.projectId) {
      setProjectId(jump.projectId);
      if (jump.blockId) setBlockId(jump.blockId);
      setFloor(null);
      if (!jump.find) setSearch("");
    }
    if (jump.find) setSearch(jump.find);
  }, [live, jump]);

  const project = state.projects.find((item) => item.id === projectId) ?? state.projects[0];
  const blocks = state.blocks.filter((item) => item.projectId === (project?.id ?? projectId));
  const block = blocks.find((item) => item.id === blockId) ?? blocks[0];

  const clientNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const contract of state.contracts) {
      const name = clientById(state, contract.clientId)?.fullName;
      if (!name) continue;
      const prev = map.get(contract.unitId);
      map.set(contract.unitId, prev ? `${prev} ${name}` : name);
    }
    return map;
  }, [state]);

  const units = useMemo(() => {
    if (!block) return [];
    const needle = search.trim().toLocaleLowerCase("ru");
    return state.units.filter((unit) => {
      if (unit.blockId !== block.id) return false;
      if (floor != null && unit.floor !== floor) return false;
      if (status && unit.status !== status) return false;
      if (rooms === "commercial") {
        if (unit.category !== "commercial") return false;
      } else if (rooms) {
        const count = Number(rooms);
        if (unit.category === "commercial" || unit.category === "parking" || unit.category === "storage" || unit.rooms !== count) return false;
      }
      if (!needle) return true;
      const name = clientNames.get(unit.id) ?? "";
      return `${unit.unitNumber} ${name}`.toLocaleLowerCase("ru").includes(needle);
    });
  }, [state.units, block, floor, status, rooms, search, clientNames]);

  const blockUnits = useMemo(() => (block ? state.units.filter((unit) => unit.blockId === block.id) : []), [state.units, block]);
  const isFiltered = units.length !== blockUnits.length;
  const soldInSlice = units.filter((unit) => unit.status === "sold" || unit.status === "installment").length;
  const conversionPct = units.length > 0 ? ((soldInSlice / units.length) * 100).toFixed(1).replace(".", ",") : "0,0";

  usePublishHeaderStats(
    [
      { label: isFiltered ? "В срезе" : "Всего", value: formatStatInt(units.length) },
      { label: "Продано", value: formatStatInt(soldInSlice), tone: "success" },
      { label: "Конверсия", value: `${conversionPct}%`, tone: "info" },
    ],
    "chess",
  );
  const savedFit = useMemo(() => parseFacadeFit(block?.facadeImageUrl ?? null), [block?.facadeImageUrl]);
  const fitDirty = Math.abs(fitDraft.top - savedFit.top) > 0.0005 || Math.abs(fitDraft.bottom - savedFit.bottom) > 0.0005;

  useEffect(() => {
    if (!full) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !unitId) setFull(false);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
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
    setFitOpen(Boolean(open && live && block?.facadeImageUrl));
    setFitError("");
  }, [block?.id, block?.facadeImageUrl, live]);

  function pickProject(next: string) {
    setProjectId(next);
    const first = state.blocks.find((item) => item.projectId === next);
    setBlockId(first?.id ?? "");
    setFloor(null);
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
    if (live) fitAfterUpload.current = targetBlockId;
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

  const counts = {
    available: units.filter((unit) => unit.status === "available").length,
    reserved: units.filter((unit) => unit.status === "reserved").length,
    installment: units.filter((unit) => unit.status === "installment").length,
    sold: units.filter((unit) => unit.status === "sold").length,
  };

  return (
    <div>
      <PageHeader
        title="Шахматка и фасад"
        actions={
          <Button variant="primary" onClick={() => setFull(true)}>
            Во весь экран
          </Button>
        }
      />
      <Tabs
        variant="segmented"
        label="Вид шахматки"
        tabs={[
          { id: "grid", label: "Сетка" },
          { id: "facade", label: "Фасад" },
          { id: "plan", label: "План этажа" },
        ]}
        value={mode}
        onChange={setMode}
      />
      {/* ЖК и блок определяют, что вообще показано, поэтому здесь поля всегда на виду, а не за кнопкой «Фильтры». */}
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <SelectField label="ЖК" value={project?.id ?? ""} onChange={(event) => pickProject(event.target.value)}>
          {state.projects.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Блок"
          value={block?.id ?? ""}
          onChange={(event) => {
            setBlockId(event.target.value);
            setFloor(null);
          }}
        >
          {blocks.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Комнаты" value={rooms} onChange={(event) => setRooms(event.target.value as typeof rooms)}>
          <option value="">Все</option>
          <option value="1">1</option>
          <option value="2">2</option>
          <option value="3">3</option>
          <option value="commercial">Коммерция</option>
        </SelectField>
        <SelectField label="Статус" value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
          <option value="">Все</option>
          {(Object.keys(STATUS_LABEL) as UnitStatus[]).map((item) => (
            <option key={item} value={item}>
              {STATUS_LABEL[item]}
            </option>
          ))}
        </SelectField>
        <TextField className="w-56" label="Поиск" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Номер или ФИО" />
        {floor != null ? (
          <label className="flex flex-col gap-1 text-[12px] text-secondary">
            <span>
              Этаж <span className="num">{floor}</span>
            </span>
            <Button variant="secondary" onClick={() => setFloor(null)}>
              Все этажи
            </Button>
          </label>
        ) : null}
      </div>

      {mode === "plan" && block ? (
        <section className="border border-line bg-canvas p-3" style={{ borderRadius: "var(--r-ctl)" }}>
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
        <section className="border border-line bg-surface p-3" style={{ borderRadius: "var(--r-ctl)" }}>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-ink">
              {project?.name} · {block.name}
            </h2>
            <p className="text-[12px] text-secondary">
              {live ? (
                <>
                  <span className="num">{block.floors}</span> эт. · <span className="num">{block.entrances}</span> под. ·{" "}
                </>
              ) : null}
              {block.currentStage} · готовность <span className="num">{block.readinessPct}%</span>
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
                <Button variant="secondary" onClick={clearFacade} disabled={facadeBusy}>
                  Убрать рендер
                </Button>
              </div>
              <p className="mb-2 text-[12px] leading-4 text-muted">
                {live
                  ? "PNG, JPEG или WebP — большой файл уменьшится, пропорции макета сохранятся."
                  : "PNG, JPEG или WebP — большой файл уменьшится автоматически."}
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
            fit={live ? fitDraft : DEFAULT_FACADE_FIT}
            editing={live && fitOpen}
            containPhoto={live}
            onFitChange={live ? setFitDraft : undefined}
          />
          {canFacade && live && block.facadeImageUrl ? (
            <div className="mt-3 border-t border-line pt-3">
              {fitOpen ? (
                <div className="grid gap-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-[13px] font-semibold text-ink">Разметка этажей</h3>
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
      ) : (
        <section className="border border-line bg-canvas p-3" style={{ borderRadius: "var(--r-ctl)" }}>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-ink">
              {project?.name ?? "ЖК"} · {block?.name ?? "Блок"}
            </h2>
            <span className="num text-[12px] text-secondary">{units.length}</span>
          </div>
          <KpiGrid
            items={[
              { label: "В продаже", value: String(counts.available) },
              { label: "В оформлении", value: String(counts.reserved) },
              { label: "В рассрочке", value: String(counts.installment) },
              { label: "Продано", value: String(counts.sold) },
            ]}
          />
          <div className="mb-2 flex items-center gap-1" role="group" aria-label="Масштаб шахматки">
            <Button variant="secondary" className="min-w-11" aria-label="Уменьшить" disabled={zoom <= 60} onClick={() => setZoom((value) => Math.max(60, value - 10))}>
              −
            </Button>
            <button type="button" className="num h-11 min-w-14 border border-line bg-surface px-2 text-[13px] text-ink hover:bg-canvas md:h-8" style={{ borderRadius: "var(--r-ctl)" }} onClick={() => setZoom(100)} title="Сбросить масштаб">
              {zoom}%
            </button>
            <Button variant="secondary" className="min-w-11" aria-label="Увеличить" disabled={zoom >= 160} onClick={() => setZoom((value) => Math.min(160, value + 10))}>
              +
            </Button>
          </div>
          <StatusLegend />
          <div className="overflow-x-auto">
            <div style={{ zoom: zoom / 100 }}>
              <ChessGrid units={units} present={false} onSelect={setUnitId} />
            </div>
          </div>
        </section>
      )}

      {full ? (
        <div className="fixed inset-0 z-40 overflow-auto bg-canvas" role="region" aria-label="Показ шахматки">
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-canvas px-4 py-3">
            <div>
              <h2 className="text-[15px] font-semibold text-ink">Шахматка · показ</h2>
              <p className="text-[12px] text-secondary">
                {project?.name} · {block?.name}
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
          <div className="bg-canvas p-4">
            <StatusLegend />
            <ChessGrid units={units} present onSelect={setUnitId} />
          </div>
        </div>
      ) : null}
      <UnitDialog unitId={unitId} present={full} onClose={() => setUnitId(null)} />
    </div>
  );
}
