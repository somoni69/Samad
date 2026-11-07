"use client";

import { useState, type FormEvent } from "react";
import {
  blocksSummary,
  employeeById,
  formatDate,
  forecastCompletion,
  formatQty,
  ganttModel,
  projectById,
  type GanttRow,
} from "@wedom/shared";
import { Button, cn, FilterBar, KpiGrid, NumberField, PageHeader, Panel, Select, SelectField, Switch, Tabs, TextArea, TextField } from "@wedom/ui";
import { run } from "@/lib/action-feedback";
import { useFindTerm, useJumpApply } from "@/lib/find-param";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { GanttChart, type GanttUnit } from "@/features/construction/gantt-chart";
import { StageTable } from "@/features/construction/stage-table";

function parsePct(value: string) {
  const parsed = Number(value.replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(parsed)) return null;
  return Math.min(100, Math.max(0, parsed));
}

function parseAmount(value: string) {
  const parsed = Number(value.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

const GANTT_UNITS: { id: GanttUnit; label: string }[] = [
  { id: "week", label: "Недели" },
  { id: "month", label: "Месяцы" },
  { id: "quarter", label: "Кварталы" },
];

interface WorkDraft {
  name: string;
  planStart: string;
  planEnd: string;
  factStart: string;
  factEnd: string;
  pct: string;
  cost: string;
  note: string;
  afterId: string;
  offset: string;
}

function draftFromRow(row: GanttRow | null, today: string): WorkDraft {
  return {
    name: row?.name ?? "",
    planStart: row?.start ?? today,
    planEnd: row?.end ?? today,
    factStart: row?.factStart ?? "",
    factEnd: row?.factEnd ?? "",
    pct: row ? String(row.progress).replace(".", ",") : "0",
    cost: row?.costTjs !== null && row ? String(row.costTjs) : "",
    note: row?.note ?? "",
    afterId: row?.afterId ?? "",
    offset: row ? String(row.offsetDays) : "0",
  };
}

export default function SchedulePage() {
  const state = useDemo();
  const actions = useDemoActions();
  const can = useCan("schedule");
  const [blockId, setBlockId] = useState<string | null>(null);
  const [mode, setMode] = useState<"diagram" | "list">("diagram");
  const [unit, setUnit] = useState<GanttUnit>("month");
  const [stageId, setStageId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draft, setDraft] = useState<WorkDraft>(draftFromRow(null, state.today));
  const [error, setError] = useState("");
  const [full, setFull] = useState(false);
  // Палитра нашла работу по названию. Она живёт в одном блоке, а экран показывает один блок и часто —
  // диаграмму, где термин не фильтрует ничего: переход открывает нужный блок и переключает на «Список».
  const findTerm = useFindTerm();
  useJumpApply((jump) => {
    if (jump.blockId) chooseBlock(jump.blockId);
    if (jump.find) setMode("list");
  });

  const block = state.blocks.find((item) => item.id === blockId) ?? state.blocks[0] ?? null;
  const model = block ? ganttModel(state, block.id) : null;
  const stage = model?.rows.find((row) => row.id === stageId) ?? null;
  const foreman = block ? employeeById(state, block.foremanId) : undefined;
  const forecast = block ? forecastCompletion(block) : null;
  const delayed = (block?.delayDays ?? 0) > 0;
  const lateBlocks = state.blocks.filter((item) => item.delayDays > 0 && item.constructionStatus === "building").length;
  const onScheduleBlocks = state.blocks.filter((item) => item.delayDays === 0 && item.constructionStatus === "building").length;

  function openEditor(row: GanttRow | null) {
    setStageId(row?.id ?? null);
    setCreating(!row);
    setConfirmDelete(false);
    setDraft(draftFromRow(row, state.today));
    setError("");
  }

  function chooseBlock(id: string) {
    setBlockId(id);
    setStageId(null);
    setCreating(false);
    setConfirmDelete(false);
    setError("");
  }

  async function submitWork(event: FormEvent) {
    event.preventDefault();
    const pct = creating ? 0 : parsePct(draft.pct);
    if (pct === null) {
      setError("От 0 до 100.");
      return;
    }
    const afterId = draft.afterId || null;
    const offsetDays = Number(draft.offset.replace(",", ".")) || 0;
    if (creating) {
      const result = await run(
        actions.addWork({
          blockId: block?.id ?? "",
          stageName: draft.name,
          plannedStart: draft.planStart,
          plannedEnd: draft.planEnd,
          afterId,
          offsetDays,
          note: draft.note || null,
          costTjs: draft.cost ? parseAmount(draft.cost) : null,
        }),
        setError,
      );
      if (result.ok) {
        setCreating(false);
        setError("");
      }
      return;
    }
    if (!stage) return;
    const result = await run(
      actions.updateWork(stage.id, {
        stageName: draft.name,
        plannedStart: draft.planStart,
        plannedEnd: draft.planEnd,
        factStart: draft.factStart || null,
        factEnd: draft.factEnd || null,
        progressPct: pct,
        costTjs: draft.cost ? parseAmount(draft.cost) : null,
        note: draft.note || null,
        afterId,
        offsetDays,
      }),
      setError,
    );
    if (result.ok) setError("");
  }

  async function removeStage() {
    if (!stage) return;
    setConfirmDelete(false);
    const result = await run(actions.deleteWork(stage.id), setError);
    if (result.ok) openEditor(null);
  }

  if (full && block) {
    return (
      <div className="fixed inset-0 z-50 overflow-auto bg-canvas p-3">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 pb-3">
          <div className="text-[14px] font-medium text-ink">
            {block.name}
            <span className="ml-2 text-[12px] text-secondary">{projectById(state, block.projectId)?.name}</span>
            <span className="num ml-2 text-[12px] text-secondary">{formatQty(block.readinessPct)}%</span>
          </div>
          <Button onClick={() => setFull(false)}>Обычный вид</Button>
        </div>
        {model ? (
          <div className="mx-auto max-w-[1400px]">
            <GanttChart model={model} selectedId={stageId} onSelect={(id) => openEditor(model.rows.find((row) => row.id === id) ?? null)} unit={unit} />
            <p className="mt-2 text-[12px] text-secondary">
              Во весь экран открыта только диаграмма. Сводка, список блоков и окно работы — в обычном виде.
            </p>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="График стройки"
        description="План и факт по каждой работе. Статус считает программа, полосу плана можно потянуть прямо на диаграмме, отставание блока двигает прогноз сдачи."
      />
      {!block ? (
        <Panel className="px-3 py-8 text-center text-[13px] text-secondary">Блоков пока нет. Их заводят в разделе «Проекты» — там же, где ЖК и квартиры.</Panel>
      ) : (
        <>
          <Panel className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 px-3 py-2 text-[13px]">
            <span className="text-secondary">
              Блоков <span className="num font-medium text-ink">{state.blocks.length}</span>
            </span>
            <span className="text-secondary">
              Отстают{" "}
              <span className={"num font-medium " + (lateBlocks > 0 ? "text-bad-ink" : "text-ink")}>{lateBlocks}</span>
            </span>
            <span className="text-secondary">
              Идут по графику <span className="num font-medium text-ink">{onScheduleBlocks}</span>
            </span>
          </Panel>

          <div className="grid items-start gap-3 lg:grid-cols-[280px_minmax(0,1fr)]">
            <Panel>
              <div className="border-b border-line px-3 py-2 text-[12px] font-medium text-secondary">Блоки</div>
              {state.blocks.map((item) => {
                const active = item.id === block.id;
                const projectName = projectById(state, item.projectId)?.name ?? "—";
                const itemForecast = forecastCompletion(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => chooseBlock(item.id)}
                    className={`w-full border-b border-line px-3 py-2 text-left transition-colors duration-[var(--motion-fast)] last:border-b-0 ${active ? "bg-tint text-navy-hover" : "bg-surface text-ink hover:bg-canvas"}`}
                    aria-pressed={active}
                  >
                    <div className="text-[12px] text-secondary">{projectName}</div>
                    <div className="mt-0.5 flex items-baseline justify-between gap-2">
                      <span className={`text-[13px] font-medium ${active ? "text-navy-hover" : "text-ink"}`}>{item.name}</span>
                      <span className="num text-[13px] text-ink">{formatQty(item.readinessPct)}%</span>
                    </div>
                    <div className={`num mt-0.5 text-[12px] ${item.delayDays > 0 ? "text-bad-ink" : "text-muted"}`}>
                      {item.delayDays > 0 ? `+${item.delayDays} дн.` : "по графику"}
                      {item.constructionStatus === "commissioned" ? " · сдан" : itemForecast ? ` · до ${formatDate(itemForecast)}` : ""}
                    </div>
                    <div className="mt-0.5 truncate text-[12px] text-secondary">Сейчас: {item.currentStage || "этап не указан"}</div>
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
                    hint: model
                      ? `готово работ ${model.rows.filter((row) => row.status === "done").length} из ${model.rows.length}`
                      : block.lastVerifiedAt
                        ? `проверено ${formatDate(block.lastVerifiedAt)}`
                        : "ещё не обновлялся",
                  },
                  {
                    label: "СДАЧА",
                    value: formatDate(block.plannedCompletion),
                    hint: block.commissionedAt ? `сдан ${formatDate(block.commissionedAt)}` : delayed && forecast ? `прогноз: ${formatDate(forecast)}` : "по графику",
                  },
                  { label: "СЕЙЧАС", value: block.currentStage || "этап не указан", hint: foreman ? `отвечает ${foreman.fullName}` : "директор и администратор" },
                  { label: "ОТСТАВАНИЕ", value: delayed ? `+${block.delayDays} дней` : "идём по графику", hint: block.lastVerifiedAt ? `проверено ${formatDate(block.lastVerifiedAt)}` : "ещё не проверялся" },
                ]}
              />
              <FilterBar>
                {can.edit ? (
                  <label className="mr-auto inline-flex h-11 items-center gap-2 text-[13px] text-secondary md:h-8">
                    Отвечает за график:
                    <SelectField
                      className="min-w-56"
                      value={block.foremanId}
                      onChange={async (event) => {
                        await run(actions.setBlockForeman(block.id, event.target.value || null));
                      }}
                    >
                      <option value="">Директор и администратор</option>
                      {state.employees
                        .filter((item) => item.status === "active")
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.fullName} · {item.position}
                          </option>
                        ))}
                    </SelectField>
                  </label>
                ) : null}
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  {can.edit ? (
                    <>
                      <Button onClick={async () => await run(actions.verifyBlock(block.id))}>Проверено, без изменений</Button>
                      <Button
                        onClick={() => {
                          if (!model) {
                            void run(actions.addTypicalSchedule(block.id));
                            return;
                          }
                          const anchor = stage;
                          setStageId(null);
                          setCreating(true);
                          setDraft({ ...draftFromRow(null, state.today), planStart: anchor?.end ?? state.today, planEnd: anchor?.end ?? state.today, afterId: anchor?.id ?? "" });
                          setError("");
                        }}
                      >
                        {model ? "Новая работа" : "Добавить типовой график"}
                      </Button>
                    </>
                  ) : null}
                  <Button onClick={model ? () => setFull(true) : undefined} disabled={!model}>
                    Во весь экран
                  </Button>
                  <Switch
                    className="h-11 md:h-8"
                    checked={block.showProgressToBuyers}
                    disabled={!can.edit}
                    label="Показывать ход стройки покупателям"
                    onChange={async (value) => {
                      await run(actions.setShowProgress(block.id, value));
                    }}
                  />
                </div>
              </FilterBar>

              {model ? (
                <>
                  <div className="mb-2 flex flex-col gap-1 border-b border-line md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-x-4 md:gap-y-1">
                    <Tabs
                      className="mb-0 min-w-0 border-b-0 md:flex-1"
                      tabs={[
                        { id: "diagram", label: "Диаграмма" },
                        { id: "list", label: "Список" },
                      ]}
                      value={mode}
                      onChange={(id) => setMode(id === "list" ? "list" : "diagram")}
                    />
                    {mode === "diagram" ? (
                      <div className="flex shrink-0 items-center gap-2 self-start pb-1 text-[12px] text-secondary md:self-auto md:pb-0">
                        <span className="font-medium">Ось</span>
                        <div role="group" aria-label="Масштаб оси" className="inline-flex overflow-hidden border border-line bg-surface" style={{ borderRadius: 2 }}>
                          {GANTT_UNITS.map((item) => {
                            const active = unit === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setUnit(item.id)}
                                className={cn(
                                  "inline-flex h-11 min-w-16 items-center justify-center border-l border-line px-2.5 text-[12px] font-medium outline-none transition-colors duration-[var(--motion-fast)] first:border-l-0 focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-navy md:h-8",
                                  active ? "bg-tint text-navy-hover" : "text-secondary hover:bg-canvas hover:text-ink",
                                )}
                              >
                                {item.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </div>
                  {mode === "diagram" ? (
                    <GanttChart
                      model={model}
                      selectedId={stageId}
                      onSelect={(id) => openEditor(model.rows.find((row) => row.id === id) ?? null)}
                      onMove={can.edit ? (id, deltaDays) => void run(actions.moveWork(id, deltaDays)) : undefined}
                      unit={unit}
                    />
                  ) : (
                    <StageTable rows={model.rows} onSelect={(row) => openEditor(row)} initialQuery={findTerm} />
                  )}
                </>
              ) : (
                <Panel className="px-3 py-8 text-center">
                  <p className="text-[13px] text-secondary">График пока пуст.</p>
                  {can.edit ? (
                    <div className="mt-3">
                      <Button onClick={async () => await run(actions.addTypicalSchedule(block.id))}>Добавить типовой график</Button>
                    </div>
                  ) : null}
                </Panel>
              )}

              {stage ? (
                <Panel className="mt-3 px-3 py-3">
                  <form key={stage.id} className="grid gap-3 md:grid-cols-3" onSubmit={submitWork}>
                    <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-3">
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-ink">{stage.name}</div>
                        <div className="num text-[12px] text-secondary">
                          план {formatDate(stage.start)} — {formatDate(stage.end)}
                          {stage.factStart ? ` · факт с ${formatDate(stage.factStart)}` : ""}
                        </div>
                      </div>
                      {can.edit ? (
                        confirmDelete ? (
                          <>
                            <Button variant="danger" onClick={removeStage}>
                              Удалить
                            </Button>
                            <Button onClick={() => setConfirmDelete(false)}>Нет</Button>
                          </>
                        ) : (
                          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                            Удалить работу
                          </Button>
                        )
                      ) : null}
                    </div>
                    <TextField label="Работа" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} disabled={!can.edit} maxLength={120} />
                    <TextField label="План: начало" type="date" value={draft.planStart} onChange={(event) => setDraft({ ...draft, planStart: event.target.value })} disabled={!can.edit} />
                    <TextField label="План: окончание" type="date" value={draft.planEnd} onChange={(event) => setDraft({ ...draft, planEnd: event.target.value })} disabled={!can.edit} />
                    <TextField label="Факт: начало" type="date" value={draft.factStart} onChange={(event) => setDraft({ ...draft, factStart: event.target.value })} disabled={!can.edit} />
                    <TextField label="Факт: окончание" type="date" value={draft.factEnd} onChange={(event) => setDraft({ ...draft, factEnd: event.target.value })} disabled={!can.edit} />
                    <NumberField label="Готовность, %" value={draft.pct} onChange={(event) => setDraft({ ...draft, pct: event.target.value })} disabled={!can.edit} maxLength={6} />
                    <NumberField label="Стоимость, сомони" value={draft.cost} onChange={(event) => setDraft({ ...draft, cost: event.target.value })} disabled={!can.edit} placeholder="Например: 120 000" />
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <span className="text-[12px] font-medium leading-4 text-secondary">После работы</span>
                      <Select
                        value={draft.afterId}
                        onChange={(event) => setDraft({ ...draft, afterId: event.target.value })}
                        className="w-full"
                      >
                        <option value="">Связи нет</option>
                        {(model?.rows ?? [])
                          .filter((row) => row.id !== stage.id)
                          .map((row) => (
                            <option key={row.id} value={row.id}>
                              {row.name}
                            </option>
                          ))}
                      </Select>
                      <span className="text-[12px] text-muted">Показывает порядок на диаграмме</span>
                    </div>
                    <NumberField
                      label="Отступ, дней"
                      hint="Минус — нахлёст: началось до окончания предыдущей"
                      value={draft.offset}
                      onChange={(event) => setDraft({ ...draft, offset: event.target.value })}
                    />
                    <TextArea
                      label="Заметка"
                      className="md:col-span-2"
                      value={draft.note}
                      onChange={(event) => setDraft({ ...draft, note: event.target.value })}
                      disabled={!can.edit}
                      maxLength={500}
                      placeholder="Необязательно: что мешает, что ждём"
                    />
                    <div className="flex flex-wrap gap-2 md:col-span-3">
                      {can.edit ? (
                        <Button type="submit" variant="primary">
                          Сохранить
                        </Button>
                      ) : null}
                      <Button onClick={() => openEditor(null)}>Закрыть</Button>
                      {error ? <p className="w-full text-[12px] text-bad-ink" role="alert">{error}</p> : null}
                    </div>
                    <p className="text-[12px] text-secondary md:col-span-3">
                      Готовность прораб отмечает раз в неделю. 100% или дата фактического окончания — работа готова.
                    </p>
                  </form>
                </Panel>
              ) : creating ? (
                <Panel className="mt-3 px-3 py-3">
                  <form className="grid gap-3 md:grid-cols-3" onSubmit={submitWork}>
                    <div className="text-[13px] font-medium text-ink md:col-span-3">Новая работа</div>
                    <TextField
                      label="Работа"
                      value={draft.name}
                      onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                      placeholder="Например: Каркас 1–5 этажи"
                      maxLength={120}
                      autoFocus
                    />
                    <TextField label="План: начало" type="date" value={draft.planStart} onChange={(event) => setDraft({ ...draft, planStart: event.target.value })} />
                    <TextField label="План: окончание" type="date" value={draft.planEnd} onChange={(event) => setDraft({ ...draft, planEnd: event.target.value })} />
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <span className="text-[12px] font-medium leading-4 text-secondary">После работы</span>
                      <Select
                        value={draft.afterId}
                        onChange={(event) => setDraft({ ...draft, afterId: event.target.value })}
                        className="w-full"
                      >
                        <option value="">Связи нет</option>
                        {(model?.rows ?? []).map((row) => (
                          <option key={row.id} value={row.id}>
                            {row.name}
                          </option>
                        ))}
                      </Select>
                      <span className="text-[12px] text-muted">Начало посчитается само: окончание выбранной работы + отступ</span>
                    </div>
                    <NumberField label="Отступ, дней" hint="Минус — нахлёст: начать до окончания." value={draft.offset} onChange={(event) => setDraft({ ...draft, offset: event.target.value })} />
                    <NumberField label="Стоимость, сомони" value={draft.cost} onChange={(event) => setDraft({ ...draft, cost: event.target.value })} placeholder="Например: 120 000" />
                    <TextArea label="Заметка" className="md:col-span-3" value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} maxLength={500} placeholder="Необязательно: что мешает, что ждём" />
                    <div className="flex flex-wrap gap-2 md:col-span-3">
                      <Button type="submit" variant="primary">
                        Сохранить
                      </Button>
                      <Button onClick={() => setCreating(false)}>Отменить</Button>
                      {error ? <p className="w-full text-[12px] text-bad-ink" role="alert">{error}</p> : null}
                    </div>
                  </form>
                </Panel>
              ) : null}
            </div>
          </div>
        </>
      )}
    </>
  );
}
