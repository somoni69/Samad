"use client";

import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { clientById, type UnitStatus } from "@wedom/shared";
import { Button, FileField, FilterBar, KpiGrid, PageHeader, SelectField, STATUS_LABEL, Tabs, TextField } from "@wedom/ui";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { prepareFacadeImage } from "@/lib/facade-image";
import { ChessFacade } from "@/features/sales/chess-facade";
import { FloorPlan } from "@/features/sales/floor-plan";
import { ChessGrid, StatusLegend } from "@/features/sales/chess-grid";
import { UnitDialog } from "@/features/sales/unit-dialog";

export default function ChessPage() {
  const state = useDemo();
  const actions = useDemoActions();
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
    try {
      const prepared = await prepareFacadeImage(file);
      if ("error" in prepared) {
        setFacadeError(prepared.error);
        return;
      }
      const result = await actions.setFacadeImage(targetBlockId, prepared.dataUrl);
      if (!result.ok) setFacadeError(result.reason);
    } finally {
      setFacadeBusy(false);
    }
  }

  async function clearFacade() {
    if (!block) return;
    const result = await actions.setFacadeImage(block.id, null);
    setFacadeError(result.ok ? "" : result.reason);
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
        description="Сетка с этажами снизу вверх, фасад блока и показ без цен и долгов."
        actions={
          <Button variant="primary" onClick={() => setFull(true)}>
            Во весь экран
          </Button>
        }
      />
      <Tabs
        tabs={[
          { id: "grid", label: "Сетка" },
          { id: "facade", label: "Фасад" },
          { id: "plan", label: "План этажа" },
        ]}
        value={mode}
        onChange={setMode}
      />
      <FilterBar>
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
      </FilterBar>

      {mode === "plan" && block ? (
        <section className="border border-line bg-canvas p-3" style={{ borderRadius: 6 }}>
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
        <section className="border border-line bg-surface p-3" style={{ borderRadius: 6 }}>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-ink">
              {project?.name} · {block.name}
            </h2>
            <p className="text-[12px] text-secondary">
              {block.currentStage} · готовность <span className="num">{block.readinessPct}%</span>
              {block.delayDays > 0 ? (
                <>
                  {" "}
                  · отставание <span className="num">{block.delayDays}</span> дн.
                </>
              ) : null}
            </p>
          </div>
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
          <p className="mb-2 text-[12px] leading-4 text-muted">PNG, JPEG или WebP — большой файл уменьшится автоматически.</p>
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
          />
        </section>
      ) : (
        <section className="border border-line bg-canvas p-3" style={{ borderRadius: 6 }}>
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
            <button type="button" className="num h-11 min-w-14 border border-line bg-surface px-2 text-[13px] text-ink hover:bg-canvas md:h-8" style={{ borderRadius: 6 }} onClick={() => setZoom(100)} title="Сбросить масштаб">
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
        <div className="fixed inset-0 z-40 overflow-auto bg-white" role="region" aria-label="Показ шахматки">
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-white px-4 py-3">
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
