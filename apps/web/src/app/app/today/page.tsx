"use client";

import { useEffect, useState, type DragEvent } from "react";
import { Building2, CalendarDays, MessageCircle, Phone } from "lucide-react";
import { formatDate, projectById, telHref, textMatches, whatsappHref, type TaskBucket } from "@wedom/shared";
import { Button, FilterBar, KpiGrid, PageHeader, Panel, Tabs, TextField } from "@wedom/ui";
import { TaskExtras, useTaskMeta } from "@/features/tasks/task-extras";
import { TASK_BUCKET_LABEL, TASK_CATEGORY_LABEL, TaskModal } from "@/features/tasks/task-modal";
import { run } from "@/lib/action-feedback";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { useDataMode } from "@/lib/data-mode";
import { useFindTerm } from "@/lib/find-param";
import { useStickyList } from "@/lib/use-sticky-list";

/** Полоска сверху колонки: чем ближе срок, тем тревожнее цвет. */
const BUCKET_MARK: Record<TaskBucket, string> = {
  overdue: "var(--c-bad)",
  today: "var(--c-action)",
  tomorrow: "var(--s-res-line)",
  week: "var(--c-ink-2)",
  next_week: "var(--s-ins-line)",
  later: "var(--c-field)",
};

/** Колонки, которые можно свернуть в полоску, — по умолчанию они свёрнуты, как дальние этапы у лидов. */
const COLLAPSIBLE_BUCKETS: TaskBucket[] = ["next_week", "later"];

const BUCKETS: TaskBucket[] = ["overdue", "today", "tomorrow", "week", "next_week", "later"];

export default function TodayPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const live = useDataMode() === "live";
  const can = useCan("today");
  const [scope, setScope] = useState<"mine" | "all">("all");
  const [showDone, setShowDone] = useState(false);
  // Поиск по доске — в живом контуре задач больше, чем видно без фильтра.
  const [query, setQuery] = useState("");
  const findTerm = useFindTerm();
  useEffect(() => {
    if (!findTerm) return;
    setQuery(findTerm);
    // Найденная выполненная задача иначе спрятана: доска по умолчанию показывает только открытые.
    setShowDone(true);
  }, [findTerm]);
  const [open, setOpen] = useState(false);
  const [presetBucket, setPresetBucket] = useState<TaskBucket>("today");
  const [collapsed, toggleBucket] = useStickyList<TaskBucket>("wedom.today.collapsed", COLLAPSIBLE_BUCKETS);
  const taskMeta = useTaskMeta();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overBucket, setOverBucket] = useState<TaskBucket | null>(null);

  const scoped = state.tasks.filter((task) => scope === "all" || task.mine);
  const needle = query.trim();
  // Пока на доске фильтр, свёрнутые колонки развёрнуты: найденная палитрой карточка не должна прятаться в полоске.
  const folded = needle ? [] : collapsed;
  // Kpi и счётки вкладок считаются по всей выборке: фильтр касается только доски.
  const visible = scoped
    .filter((task) => showDone || !task.done)
    .filter((task) => textMatches(`${task.title} ${task.phone ?? ""} ${TASK_CATEGORY_LABEL[task.category]}`, needle));
  const openTasks = scoped.filter((task) => !task.done);
  const doneCount = scoped.length - openTasks.length;

  return (
    <>
      <PageHeader
        title="Дела на сегодня"
        description="Задачи по срокам: от просроченных до поздних."
        actions={
          <>
            <Button variant="secondary" onClick={() => setShowDone((value) => !value)}>
              {showDone ? "Скрыть выполненные" : "Показать выполненные"}
            </Button>
            {can.create ? (
              <Button
                variant="primary"
                onClick={() => {
                  setPresetBucket("today");
                  setOpen(true);
                }}
              >
                + Задача
              </Button>
            ) : null}
          </>
        }
      />
      <KpiGrid
        items={[
          { label: "В работе", value: String(openTasks.length) },
          { label: "Просрочено", value: String(openTasks.filter((task) => task.bucket === "overdue").length) },
          { label: "На сегодня", value: String(openTasks.filter((task) => task.bucket === "today").length) },
          { label: "Выполнено", value: String(doneCount) },
        ]}
      />
      <Tabs
        tabs={[
          { id: "mine", label: "Мои", count: state.tasks.filter((task) => task.mine).length },
          { id: "all", label: "Все", count: state.tasks.length },
        ]}
        value={scope}
        onChange={(id) => setScope(id as "mine" | "all")}
      />
      <FilterBar>
        <span className="pb-1 text-[12px] text-secondary">
          {scope === "mine" ? "Только задачи, назначенные вам." : live ? "Все задачи компании." : "Все задачи демо-контура."}{" "}
          {showDone ? "Выполненные на доске." : "Выполненные скрыты."} Перетащите карточку в другую колонку, и срок перенесётся сам.
          Колонки «На следующей неделе» и «Позже» можно свернуть в полоску.
        </span>
        {live ? (
          <TextField
            className="ml-auto w-72"
            label="Поиск"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Название, категория или телефон"
            autoComplete="off"
          />
        ) : null}
      </FilterBar>
      {needle && visible.length === 0 ? (
        <p className="mb-2 text-[13px] text-secondary" role="status">
          Ни одна карточка не подходит под «{query.trim()}». {showDone ? "" : "Выполненные могут быть скрыты."}
        </p>
      ) : null}
      <div className="overflow-x-auto">
        <div
          className="grid gap-2"
          style={{
            gridTemplateColumns: BUCKETS.map((bucket) => (folded.includes(bucket) ? "44px" : "minmax(216px, 1fr)")).join(" "),
            minWidth: 216 * (BUCKETS.length - folded.length) + 44 * folded.length,
          }}
        >
          {BUCKETS.map((bucket) => {
            const items = visible
              .filter((task) => task.bucket === bucket)
              .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title, "ru"));
            const dropTask = (event: DragEvent<HTMLElement>, target: TaskBucket) => {
              event.preventDefault();
              const id = event.dataTransfer.getData("text/plain") || dragId;
              const task = state.tasks.find((row) => row.id === id);
              setDragId(null);
              setOverBucket(null);
              if (task && task.bucket !== target) void run(actions.moveTask(task.id, target));
            };
            if (folded.includes(bucket)) {
              return (
                <button
                  key={bucket}
                  type="button"
                  onClick={() => toggleBucket(bucket)}
                  onDragOver={(event) => {
                    if (!dragId) return;
                    event.preventDefault();
                  }}
                  onDrop={(event) => dropTask(event, bucket)}
                  aria-label={`Развернуть колонку ${TASK_BUCKET_LABEL[bucket]}`}
                  title="Развернуть"
                  className="flex min-h-40 flex-col items-center gap-2 border border-line bg-surface py-2 text-[13px] text-ink hover:bg-canvas"
                  style={{ borderRadius: 2, borderTop: `2px solid ${BUCKET_MARK[bucket]}` }}
                >
                  <span className="num text-secondary">{items.length}</span>
                  <span className="font-medium" style={{ writingMode: "vertical-rl" }}>
                    {TASK_BUCKET_LABEL[bucket]}
                  </span>
                </button>
              );
            }
            return (
              <div
                key={bucket}
                onDragOver={(event) => {
                  if (!dragId) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  if (overBucket !== bucket) setOverBucket(bucket);
                }}
                onDrop={(event) => dropTask(event, bucket)}
              >
                <Panel className={`min-w-[216px] p-2 transition-colors duration-[120ms] ${overBucket === bucket && dragId ? "!border-navy !bg-tint" : ""}`}>
                  <div className="mb-2 h-0.5" style={{ background: BUCKET_MARK[bucket] }} />
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h2 className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{TASK_BUCKET_LABEL[bucket]}</h2>
                    <span className="num text-[12px] text-secondary">{items.length}</span>
                    {can.create ? (
                      <button
                        type="button"
                        aria-label={`Добавить задачу в колонку ${TASK_BUCKET_LABEL[bucket]}`}
                        title="Добавить задачу"
                        className="grid h-11 w-11 place-items-center border border-line text-[15px] md:h-7 md:w-7 leading-none text-navy hover:bg-canvas"
                        style={{ borderRadius: 2 }}
                        onClick={() => {
                          setPresetBucket(bucket);
                          setOpen(true);
                        }}
                      >
                        +
                      </button>
                    ) : null}
                    {COLLAPSIBLE_BUCKETS.includes(bucket) && !needle ? (
                      <button
                        type="button"
                        aria-label={`Свернуть колонку ${TASK_BUCKET_LABEL[bucket]}`}
                        title="Свернуть"
                        className="grid h-11 w-11 place-items-center border border-line text-[13px] md:h-7 md:w-7 leading-none text-secondary hover:bg-canvas"
                        style={{ borderRadius: 2 }}
                        onClick={() => toggleBucket(bucket)}
                      >
                        ‹
                      </button>
                    ) : null}
                  </div>
                  <div className="flex min-h-24 flex-col gap-1.5">
                    {items.length === 0 ? <p className="text-[12px] text-muted">Нет задач</p> : null}
                    {items.map((task) => {
                      const projectName = task.projectId ? (projectById(state, task.projectId)?.name ?? "Объект не найден") : "Без объекта";
                      const overdue = task.bucket === "overdue" && !task.done;
                      const tone = task.done ? "done" : overdue ? "overdue" : task.bucket === "today" ? "today" : "none";
                      return (
                        <div
                          key={task.id}
                          draggable={can.edit}
                          onDragStart={(event) => {
                            event.dataTransfer.setData("text/plain", task.id);
                            event.dataTransfer.effectAllowed = "move";
                            setDragId(task.id);
                          }}
                          onDragEnd={() => {
                            setDragId(null);
                            setOverBucket(null);
                          }}
                          data-tone={tone}
                          data-dragging={dragId === task.id}
                          className={`task-card ${can.edit ? "cursor-grab active:cursor-grabbing" : ""}`}
                        >
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                            <span className="task-chip" data-tone={task.category}>
                              {TASK_CATEGORY_LABEL[task.category]}
                            </span>
                            <span className="task-chip num ml-auto shrink-0" data-tone={overdue ? "overdue" : "date"}>
                              <CalendarDays size={11} aria-hidden />
                              {formatDate(task.dueDate)}
                            </span>
                          </div>
                          <div className="mt-2.5 flex items-start gap-2.5">
                            <label className="-m-1.5 flex shrink-0 p-1.5">
                              <input
                                type="checkbox"
                                className="task-check"
                                checked={task.done}
                                disabled={!can.edit}
                                aria-label={task.done ? `Вернуть: ${task.title}` : `Выполнена: ${task.title}`}
                                onChange={async () => {
                                  await run(actions.toggleTask(task.id));
                                }}
                              />
                            </label>
                            <div className={`min-w-0 flex-1 text-[13px] leading-5 ${task.done ? "text-muted line-through decoration-strong" : "font-medium text-ink"}`}>{task.title}</div>
                          </div>
                          <div className="mt-2 flex items-center gap-1.5 text-[12px] text-secondary">
                            <Building2 size={12} className="shrink-0 text-muted" aria-hidden />
                            <span className="min-w-0 truncate">{projectName}</span>
                          </div>
                          {task.phone ? (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <a href={telHref(task.phone)} className="task-chip num" data-tone="link">
                                <Phone size={11} aria-hidden />
                                {task.phone}
                              </a>
                              <a href={whatsappHref(task.phone)} className="task-chip" data-tone="link" target="_blank" rel="noreferrer">
                                <MessageCircle size={11} aria-hidden />
                                WhatsApp
                              </a>
                            </div>
                          ) : null}
                          <TaskExtras task={task} meta={taskMeta.byTask.get(task.id)?.data} save={taskMeta.save} reload={taskMeta.reload} canEdit={can.edit} />
                        </div>
                      );
                    })}
                  </div>
                </Panel>
              </div>
            );
          })}
        </div>
      </div>
      {open ? <TaskModal presetBucket={presetBucket} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

