"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  formatDate,
  forecastCompletion,
  formatQty,
  ganttModel,
  projectById,
  type GanttRow,
  currentStageOf,
} from "@wedom/shared";
import { ActionMenu, Alert, Button, Modal, NumberField, PageHeader, Panel, Select, SelectField, Switch, Tabs, TextArea, TextField, focusFirstInvalid } from "@wedom/ui";
import { Icon } from "@/components/icons/icon";
import { run } from "@/lib/action-feedback";
import { useFindTerm, useJumpApply } from "@/lib/find-param";
import { useCan } from "@/lib/permissions";
import { useAppState, useActions } from "@/lib/app-state";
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

/** Поля, которые нужны не при каждой правке: сворачиваются под «Дополнительно», значения при этом не теряются. */
function MoreFields({ children }: { children: React.ReactNode }) {
  return (
    <details className="group/more md:col-span-3">
      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 text-[13px] font-medium text-navy hover:text-navy-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy [&::-webkit-details-marker]:hidden">
        <Icon name="caret-right" size={14} className="transition-transform duration-[var(--motion-fast)] group-open/more:rotate-90" aria-hidden />
        Дополнительно
      </summary>
      <div className="mt-3 grid gap-3 md:grid-cols-3">{children}</div>
    </details>
  );
}

export default function SchedulePage() {
  const state = useAppState();
  const actions = useActions();
  const can = useCan("schedule");
  const [blockId, setBlockId] = useState<string | null>(null);
  const [mode, setMode] = useState<"diagram" | "list">("diagram");
  const [unit, setUnit] = useState<GanttUnit>("month");
  const [stageId, setStageId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draft, setDraft] = useState<WorkDraft>(draftFromRow(null, state.today));
  const [error, setError] = useState("");
  const [workErrors, setWorkErrors] = useState<{ name?: string; planStart?: string; planEnd?: string; pct?: string }>({});
  const patchWork = (partial: Partial<WorkDraft>) => {
    setDraft((prev) => ({ ...prev, ...partial }));
    setWorkErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => !(key in partial))));
  };
  const [full, setFull] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Палитра нашла работу по названию. Она живёт в одном блоке, а экран показывает один блок и часто —
  // диаграмму, где термин не фильтрует ничего: переход открывает нужный блок и переключает на «Список».
  const findTerm = useFindTerm();
  useJumpApply((jump) => {
    if (jump.blockId) chooseBlock(jump.blockId);
    if (jump.find) setMode("list");
  });

  // Пока блок не выбран, открывается первый, где уже есть работы: первым по алфавиту шёл пустой прототип.
  const block =
    state.blocks.find((item) => item.id === blockId) ??
    state.blocks.find((item) => state.construction.some((task) => task.blockId === item.id)) ??
    state.blocks[0] ??
    null;
  const model = block ? ganttModel(state, block.id) : null;
  const stage = model?.rows.find((row) => row.id === stageId) ?? null;
  const forecast = block ? forecastCompletion(block) : null;
  const delayed = (block?.delayDays ?? 0) > 0;

  // Телефон: форма работы стоит под длинной диаграммой — после выбора работы прокручиваем к ней, иначе нажатие выглядит пустым.
  const editorRef = useRef<HTMLDivElement>(null);
  const editorKey = stage ? stage.id : creating ? "new" : "";
  useEffect(() => {
    if (!editorKey || !window.matchMedia("(max-width: 767px)").matches) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    editorRef.current?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  }, [editorKey]);

  function openEditor(row: GanttRow | null) {
    setStageId(row?.id ?? null);
    setCreating(!row);
    setConfirmDelete(false);
    setDraft(draftFromRow(row, state.today));
    setError("");
    setWorkErrors({});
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
    const found: { name?: string; planStart?: string; planEnd?: string; pct?: string } = {};
    if (!draft.name.trim()) found.name = "Укажите работу";
    if (!draft.planStart) found.planStart = "Укажите начало";
    if (!draft.planEnd) found.planEnd = "Укажите окончание";
    else if (draft.planStart && draft.planEnd < draft.planStart) found.planEnd = "Окончание раньше начала";
    if (pct === null) found.pct = "Готовность — от 0 до 100";
    if (Object.values(found).some(Boolean) || pct === null) {
      setWorkErrors(found);
      focusFirstInvalid(event.currentTarget);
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
          </div>
        ) : null}
      </div>
    );
  }

  const addTypical = async () => {
    if (block) await run(actions.addTypicalSchedule(block.id));
  };

  return (
    <>
      <PageHeader title="График стройки" />
      {!block ? (
        <Panel className="px-3 py-8 text-center text-[13px] text-secondary">Блоков пока нет. Их заводят в разделе «Проекты» — там же, где ЖК и квартиры.</Panel>
      ) : (
        <>
          {/* Строка выбора: что показано (блок и вид) слева, действия справа. Остальное — настройки под «Ещё». */}
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <SelectField label="Блок" className="w-full md:w-80" value={block.id} onChange={(event) => chooseBlock(event.target.value)}>
              {state.blocks.map((item) => (
                <option key={item.id} value={item.id}>
                  {projectById(state, item.projectId)?.name ?? "—"} · {item.name}
                  {item.delayDays > 0 ? ` · +${item.delayDays} дн.` : ""}
                </option>
              ))}
            </SelectField>
            {model ? (
              <Tabs
                className="mb-0"
                variant="segmented"
                label="Вид графика"
                tabs={[
                  { id: "diagram", label: "Диаграмма" },
                  { id: "list", label: "Список" },
                ]}
                value={mode}
                onChange={(id) => setMode(id === "list" ? "list" : "diagram")}
              />
            ) : null}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {can.edit ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    if (!model) {
                      void addTypical();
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
              ) : null}
              <ActionMenu
                items={[
                  ...(can.edit ? [{ label: "Настройки графика", onSelect: () => setSettingsOpen(true) }] : []),
                  ...(can.edit ? [{ label: "Проверено, без изменений", onSelect: () => void run(actions.verifyBlock(block.id)) }] : []),
                  { label: "Во весь экран", onSelect: () => setFull(true), disabled: !model },
                ]}
              />
            </div>
          </div>

          {/* Итог по блоку одной строкой: готовность, срок сдачи, что строится сейчас. Отставание показывается, только если оно есть. */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <p className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-[13px] text-secondary">
              <span>
                Готовность <span className="num font-semibold text-ink">{formatQty(block.readinessPct)}%</span>
              </span>
              {block.commissionedAt ? (
                <span>
                  Сдан <span className="num font-semibold text-ink">{formatDate(block.commissionedAt)}</span>
                </span>
              ) : (
                <span>
                  Сдача <span className="num font-semibold text-ink">{formatDate(block.plannedCompletion)}</span>
                  {delayed ? (
                    <span className="num ml-2 text-bad-ink">
                      отстаёт на {block.delayDays} дн.{forecast ? ` · прогноз ${formatDate(forecast)}` : ""}
                    </span>
                  ) : null}
                </span>
              )}
              {!block.commissionedAt && currentStageOf(state, block) ? (
                <span>
                  Сейчас <span className="font-semibold text-ink">{currentStageOf(state, block)}</span>
                </span>
              ) : null}
            </p>
            {model && mode === "diagram" ? (
              <Tabs variant="segmented" label="Масштаб оси" tabs={GANTT_UNITS} value={unit} onChange={(id) => setUnit(id as GanttUnit)} />
            ) : null}
          </div>

          {model ? (
            mode === "diagram" ? (
              <GanttChart
                model={model}
                selectedId={stageId}
                onSelect={(id) => openEditor(model.rows.find((row) => row.id === id) ?? null)}
                onMove={can.edit ? (id, deltaDays) => void run(actions.moveWork(id, deltaDays)) : undefined}
                unit={unit}
              />
            ) : (
              <StageTable rows={model.rows} onSelect={(row) => openEditor(row)} initialQuery={findTerm} />
            )
          ) : (
            <Panel className="px-3 py-8 text-center">
              <p className="text-[13px] text-secondary">График пока пуст.</p>
              {can.edit ? (
                <div className="mt-3">
                  <Button onClick={() => void addTypical()}>Добавить типовой график</Button>
                </div>
              ) : null}
            </Panel>
          )}

          <div ref={editorRef} className="scroll-mt-28" aria-hidden="true" />
          {stage ? (
            <Panel className="mt-3 px-3 py-3">
              <form key={stage.id} noValidate className="grid gap-3 md:grid-cols-3" onSubmit={submitWork}>
                <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-3">
                  <div className="min-w-0 text-[13px] font-medium text-ink">{stage.name}</div>
                  {can.edit ? (
                    confirmDelete ? (
                      <div className="flex items-center gap-2">
                        <Button variant="danger" onClick={removeStage}>
                          Удалить
                        </Button>
                        <Button onClick={() => setConfirmDelete(false)}>Нет</Button>
                      </div>
                    ) : (
                      <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                        Удалить работу
                      </Button>
                    )
                  ) : null}
                </div>
                <TextField label="Работа" value={draft.name} error={workErrors.name} onChange={(event) => patchWork({ name: event.target.value })} disabled={!can.edit} maxLength={120} />
                <TextField label="План: начало" type="date" value={draft.planStart} error={workErrors.planStart} onChange={(event) => patchWork({ planStart: event.target.value })} disabled={!can.edit} />
                <TextField label="План: окончание" type="date" value={draft.planEnd} error={workErrors.planEnd} onChange={(event) => patchWork({ planEnd: event.target.value })} disabled={!can.edit} />
                <NumberField label="Готовность, %" value={draft.pct} error={workErrors.pct} onChange={(event) => patchWork({ pct: event.target.value })} disabled={!can.edit} maxLength={6} />
                <TextArea
                  label="Заметка"
                  className="md:col-span-2"
                  value={draft.note}
                  onChange={(event) => setDraft({ ...draft, note: event.target.value })}
                  disabled={!can.edit}
                  maxLength={500}
                  placeholder="Необязательно: что мешает, что ждём"
                />
                <MoreFields>
                  <TextField label="Факт: начало" type="date" value={draft.factStart} onChange={(event) => setDraft({ ...draft, factStart: event.target.value })} disabled={!can.edit} />
                  <TextField label="Факт: окончание" type="date" value={draft.factEnd} onChange={(event) => setDraft({ ...draft, factEnd: event.target.value })} disabled={!can.edit} />
                  <NumberField label="Стоимость, сомони" value={draft.cost} onChange={(event) => setDraft({ ...draft, cost: event.target.value })} disabled={!can.edit} placeholder="Например: 120 000" />
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <span className="text-[12px] font-medium leading-4 text-secondary">После работы</span>
                    <Select value={draft.afterId} onChange={(event) => setDraft({ ...draft, afterId: event.target.value })} className="w-full">
                      <option value="">Связи нет</option>
                      {(model?.rows ?? [])
                        .filter((row) => row.id !== stage.id)
                        .map((row) => (
                          <option key={row.id} value={row.id}>
                            {row.name}
                          </option>
                        ))}
                    </Select>
                  </div>
                  <NumberField label="Отступ, дней" value={draft.offset} onChange={(event) => setDraft({ ...draft, offset: event.target.value })} />
                </MoreFields>
                <div className="flex flex-wrap gap-2 md:col-span-3">
                  {can.edit ? (
                    <Button type="submit" variant="primary">
                      Сохранить
                    </Button>
                  ) : null}
                  <Button onClick={() => openEditor(null)}>Закрыть</Button>
                  {error ? <Alert className="w-full">{error}</Alert> : null}
                </div>
              </form>
            </Panel>
          ) : creating ? (
            <Panel className="mt-3 px-3 py-3">
              <form noValidate className="grid gap-3 md:grid-cols-3" onSubmit={submitWork}>
                <div className="text-[13px] font-medium text-ink md:col-span-3">Новая работа</div>
                <TextField
                  label="Работа"
                  value={draft.name}
                  error={workErrors.name}
                  onChange={(event) => patchWork({ name: event.target.value })}
                  placeholder="Например: Каркас 1–5 этажи"
                  maxLength={120}
                  autoFocus
                />
                <TextField label="План: начало" type="date" value={draft.planStart} error={workErrors.planStart} onChange={(event) => patchWork({ planStart: event.target.value })} />
                <TextField label="План: окончание" type="date" value={draft.planEnd} error={workErrors.planEnd} onChange={(event) => patchWork({ planEnd: event.target.value })} />
                <MoreFields>
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <span className="text-[12px] font-medium leading-4 text-secondary">После работы</span>
                    <Select value={draft.afterId} onChange={(event) => setDraft({ ...draft, afterId: event.target.value })} className="w-full">
                      <option value="">Связи нет</option>
                      {(model?.rows ?? []).map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <NumberField label="Отступ, дней" value={draft.offset} onChange={(event) => setDraft({ ...draft, offset: event.target.value })} />
                  <NumberField label="Стоимость, сомони" value={draft.cost} onChange={(event) => setDraft({ ...draft, cost: event.target.value })} placeholder="Например: 120 000" />
                  <TextArea label="Заметка" className="md:col-span-3" value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} maxLength={500} placeholder="Необязательно: что мешает, что ждём" />
                </MoreFields>
                <div className="flex flex-wrap gap-2 md:col-span-3">
                  <Button type="submit" variant="primary">
                    Сохранить
                  </Button>
                  <Button onClick={() => setCreating(false)}>Отменить</Button>
                  {error ? <Alert className="w-full">{error}</Alert> : null}
                </div>
              </form>
            </Panel>
          ) : null}

          {can.edit ? (
            <Modal
              open={settingsOpen}
              title="Настройки графика"
              onClose={() => setSettingsOpen(false)}
              footer={
                <Button variant="primary" onClick={() => setSettingsOpen(false)}>
                  Готово
                </Button>
              }
            >
              <div className="grid gap-4">
                <SelectField
                  label="Отвечает за график"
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
                <Switch
                  checked={block.showProgressToBuyers}
                  label="Показывать ход стройки покупателям"
                  onChange={async (value) => {
                    await run(actions.setShowProgress(block.id, value));
                  }}
                />
              </div>
            </Modal>
          ) : null}
        </>
      )}
    </>
  );
}
