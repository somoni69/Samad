"use client";

import { useState, type FormEvent } from "react";
import { employeeById, formatDate, formatQty, ganttModel, projectById } from "@wedom/shared";
import { Button, FilterBar, KpiGrid, NumberField, PageHeader, Panel, Tabs } from "@wedom/ui";
import { run } from "@/lib/action-feedback";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { GanttChart } from "@/features/construction/gantt-chart";
import { StageTable } from "@/features/construction/stage-table";

function parsePct(value: string) {
  const parsed = Number(value.replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(parsed)) return null;
  return Math.min(100, Math.max(0, parsed));
}

export default function SchedulePage() {
  const state = useDemo();
  const actions = useDemoActions();
  const can = useCan("schedule");
  const [blockId, setBlockId] = useState<string | null>(null);
  const [mode, setMode] = useState<"diagram" | "list">("diagram");
  const [stageId, setStageId] = useState<string | null>(null);
  const [draftPct, setDraftPct] = useState("");
  const [error, setError] = useState("");

  const block = state.blocks.find((item) => item.id === blockId) ?? state.blocks[0] ?? null;
  const model = block ? ganttModel(state, block.id) : null;
  const stage = model?.rows.find((row) => row.id === stageId) ?? null;
  const foreman = block ? employeeById(state, block.foremanId) : undefined;

  function chooseBlock(id: string) {
    setBlockId(id);
    setStageId(null);
    setDraftPct("");
    setError("");
  }

  function chooseStage(id: string, progress: number) {
    setStageId(id);
    setDraftPct(String(progress).replace(".", ","));
    setError("");
  }

  async function saveProgress(event: FormEvent) {
    event.preventDefault();
    if (!stage) return;
    const pct = parsePct(draftPct);
    if (pct === null) {
      setError("Введите число от 0 до 100.");
      return;
    }
    const result = await run(actions.updateConstruction(stage.id, pct), setError);
    if (!result.ok) {
      // A refused write keeps the stored percentage, so the field must not show a number that was never saved.
      setDraftPct(String(stage.progress).replace(".", ","));
      return;
    }
    setDraftPct(String(pct).replace(".", ","));
    setError("");
  }

  return (
    <>
      <PageHeader title="График стройки" description="Готовность блока, текущий этап и плановые работы. Отставание отмечено красной рамкой полосы." />
      {!block ? (
        <Panel className="px-3 py-8 text-center text-[13px] text-secondary">Нет блоков</Panel>
      ) : (
        <div className="grid items-start gap-3 lg:grid-cols-[280px_minmax(0,1fr)]">
          <Panel>
            <div className="border-b border-line px-3 py-2 text-[12px] font-medium text-secondary">Блоки</div>
            {state.blocks.map((item) => {
              const active = item.id === block.id;
              const projectName = projectById(state, item.projectId)?.name ?? "—";
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => chooseBlock(item.id)}
                  className="w-full border-b border-line px-3 py-2 text-left last:border-b-0"
                  style={{
                    background: active ? "#E7EEFB" : "#FFFFFF",
                    color: active ? "#1E4BB5" : undefined,
                  }}
                  aria-pressed={active}
                >
                  <div className="text-[12px] text-secondary">{projectName}</div>
                  <div className="mt-0.5 flex items-baseline justify-between gap-2">
                    <span className="text-[13px] font-medium text-ink">{item.name}</span>
                    <span className="num text-[13px] text-ink">{formatQty(item.readinessPct)}%</span>
                  </div>
                  <div className="num mt-0.5 text-[12px]" style={{ color: item.delayDays > 0 ? "#7F1D1D" : "#7A828E" }}>
                    {item.delayDays > 0 ? `+${item.delayDays} дней` : "без отставания"}
                  </div>
                </button>
              );
            })}
          </Panel>
          <div className="min-w-0">
            <KpiGrid
              items={[
                {
                  label: "ГОТОВНОСТЬ",
                  value: `${formatQty(block.readinessPct)}%`,
                  hint: block.lastVerifiedAt ? `проверено ${formatDate(block.lastVerifiedAt)}` : "ещё не проверялся",
                },
                { label: "СЕЙЧАС", value: block.currentStage },
                {
                  label: "СДАЧА",
                  value: formatDate(block.plannedCompletion),
                  hint: block.commissionedAt ? `сдан ${formatDate(block.commissionedAt)}` : undefined,
                },
                {
                  label: "ОТСТАВАНИЕ",
                  value: block.delayDays > 0 ? `+${block.delayDays} дней` : "без отставания",
                },
              ]}
            />
            <FilterBar>
              <div className="mr-auto text-[13px] text-ink">{foreman ? `${foreman.position} · ${foreman.fullName}` : "Прораб не назначен"}</div>
              {can.edit ? (
                <Button
                  onClick={async () => {
                    await run(actions.verifyBlock(block.id));
                  }}
                >
                  Проверено, без изменений
                </Button>
              ) : null}
              <label className="inline-flex h-8 items-center gap-2 border border-line bg-surface px-2 text-[13px] text-ink" style={{ borderRadius: 4 }}>
                <input
                  type="checkbox"
                  checked={block.showProgressToBuyers}
                  disabled={!can.edit}
                  onChange={async (event) => {
                    await run(actions.setShowProgress(block.id, event.target.checked));
                  }}
                />
                Показывать ход стройки покупателям
              </label>
            </FilterBar>
            <Tabs
              tabs={[
                { id: "diagram", label: "Диаграмма" },
                { id: "list", label: "Список" },
              ]}
              value={mode}
              onChange={(id) => setMode(id === "list" ? "list" : "diagram")}
            />
            {model ? (
              mode === "diagram" ? (
                <GanttChart model={model} selectedId={stageId} onSelect={(id) => {
                  const row = model.rows.find((item) => item.id === id);
                  if (row) chooseStage(row.id, row.progress);
                }} />
              ) : (
                <StageTable
                  rows={model.rows}
                  onSelect={(row) => chooseStage(row.id, row.progress)}
                />
              )
            ) : (
              <Panel className="px-3 py-8 text-center text-[13px] text-secondary">Для блока нет этапов</Panel>
            )}
            <Panel className="mt-3 px-3 py-3">
              {stage ? (
                <form key={stage.id} className="flex flex-wrap items-end gap-3" onSubmit={saveProgress}>
                  <div className="pb-1">
                    <div className="text-[13px] font-medium text-ink">{stage.name}</div>
                    <div className="num text-[12px] text-secondary">
                      {formatDate(stage.start)} — {formatDate(stage.end)}
                    </div>
                  </div>
                  <NumberField label="Готовность, %" value={draftPct} onChange={(event) => setDraftPct(event.target.value)} className="w-40" disabled={!can.edit} autoFocus autoComplete="off" />
                  {can.edit ? (
                    <Button type="submit" variant="primary">
                      Записать
                    </Button>
                  ) : null}
                  {error ? <p className="w-full text-[12px] text-[#7F1D1D]">{error}</p> : null}
                </form>
              ) : (
                <p className="text-[13px] text-secondary">Выберите этап на диаграмме или в списке и укажите процент готовности.</p>
              )}
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
