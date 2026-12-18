"use client";

import { useEffect, useState, type DragEvent } from "react";
import { Icon } from "@/components/icons/icon";
import { formatDate, projectById, telHref, textMatches, whatsappHref, type TaskBucket } from "@wedom/shared";
import { Button, PageHeader, Tabs, TextField } from "@wedom/ui";
import { TaskExtras, useTaskMeta } from "@/features/tasks/task-extras";
import { TASK_BUCKET_LABEL, TASK_CATEGORY_LABEL, TaskModal } from "@/features/tasks/task-modal";
import { run } from "@/lib/action-feedback";
import { useCan } from "@/lib/permissions";
import { useAppState, useActions } from "@/lib/app-state";
import { useFindTerm } from "@/lib/find-param";
import { useStickyList } from "@/lib/use-sticky-list";

/** Точка у заголовка колонки: чем ближе срок, тем тревожнее цвет. */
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
  const state = useAppState();
  const actions = useActions();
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
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          className="mb-0"
          variant="segmented"
          label="Чьи задачи"
          tabs={[
            // Счётчик — то, что видно на доске: выполненные показываются только по кнопке.
            { id: "mine", label: "Мои", count: state.tasks.filter((task) => task.mine && (showDone || !task.done)).length },
            { id: "all", label: "Все", count: state.tasks.filter((task) => showDone || !task.done).length },
          ]}
          value={scope}
          onChange={(id) => setScope(id as "mine" | "all")}
        />
        <TextField
          className="w-full md:w-72"
          aria-label="Поиск"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Название, категория или телефон"
          autoComplete="off"
        />
      </div>
      {needle && visible.length === 0 ? (
        <p className="mb-2 text-[13px] text-secondary" role="status">
          Ни одна карточка не подходит под «{query.trim()}». {showDone ? "" : "Выполненные могут быть скрыты."}
        </p>
      ) : null}
      <div className="overflow-x-auto bg-canvas">
        <div
          className="board-grid grid gap-2.5"
          style={{
            gridTemplateColumns: BUCKETS.map((bucket) => (folded.includes(bucket) ? "44px" : "minmax(var(--lane), 1fr)")).join(" "),
            minWidth: `calc(var(--lane) * ${BUCKETS.length - folded.length} + ${44 * folded.length}px)`,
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
                  className="board-folded"
                  style={{ ["--mark" as string]: BUCKET_MARK[bucket] }}
                >
                  <span className="board-dot" aria-hidden />
                  <span className="board-count num">{items.length}</span>
                  <span style={{ writingMode: "vertical-rl" }}>
                    {TASK_BUCKET_LABEL[bucket]}
                  </span>
                </button>
              );
            }
            return (
              <section
                key={bucket}
                aria-label={TASK_BUCKET_LABEL[bucket]}
                className="board-lane"
                data-over={overBucket === bucket && Boolean(dragId)}
                style={{ ["--mark" as string]: BUCKET_MARK[bucket] }}
                onDragOver={(event) => {
                  if (!dragId) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  if (overBucket !== bucket) setOverBucket(bucket);
                }}
                onDrop={(event) => dropTask(event, bucket)}
              >
                  <div className="board-head">
                    <span className="board-dot" aria-hidden />
                    <h2 className="board-title">{TASK_BUCKET_LABEL[bucket]}</h2>
                    <span className="board-count num">{items.length}</span>
                    {can.create ? (
                      <button
                        type="button"
                        aria-label={`Добавить задачу в колонку ${TASK_BUCKET_LABEL[bucket]}`}
                        title="Добавить задачу"
                        className="board-icon-btn"
                        onClick={() => {
                          setPresetBucket(bucket);
                          setOpen(true);
                        }}
                      >
                        <Icon name="plus" weight="bold" size={14} aria-hidden />
                      </button>
                    ) : null}
                    {COLLAPSIBLE_BUCKETS.includes(bucket) && !needle ? (
                      <button
                        type="button"
                        aria-label={`Свернуть колонку ${TASK_BUCKET_LABEL[bucket]}`}
                        title="Свернуть"
                        className="board-icon-btn"
                        onClick={() => toggleBucket(bucket)}
                      >
                        <Icon name="caret-right" weight="bold" size={14} aria-hidden className="rotate-180" />
                      </button>
                    ) : null}
                  </div>
                  <div className="flex min-h-24 flex-col gap-1.5">
                    {items.length === 0 ? <p className="board-empty">Нет задач</p> : null}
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
                          <div className="flex items-center gap-2">
                            <span className="task-tag min-w-0 flex-1 truncate" data-tone={task.category}>
                              {TASK_CATEGORY_LABEL[task.category]}
                            </span>
                            <span className="task-due num" data-late={overdue} title={formatDate(task.dueDate)}>
                              {formatDate(task.dueDate).slice(0, 5)}
                            </span>
                          </div>
                          <div className="mt-2 flex items-start gap-2.5">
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
                            <div className="min-w-0 flex-1">
                              <div className={`text-[13px] leading-5 ${task.done ? "text-muted line-through decoration-strong" : "font-medium text-ink"}`}>{task.title}</div>
                              <div className="mt-0.5 truncate text-[12px] text-muted">{projectName}</div>
                            </div>
                          </div>
                          <TaskExtras
                            task={task}
                            meta={taskMeta.byTask.get(task.id)?.data}
                            save={taskMeta.save}
                            reload={taskMeta.reload}
                            canEdit={can.edit}
                            leading={
                              task.phone ? (
                                <>
                                  <a href={telHref(task.phone)} className="task-phone num" title="Позвонить">
                                    <Icon name="phone" size={12} aria-hidden />
                                    {task.phone}
                                  </a>
                                  <a href={whatsappHref(task.phone)} className="task-icon-btn" data-tone="wa" target="_blank" rel="noreferrer" aria-label="WhatsApp" title="WhatsApp">
                                    <Icon name="whatsapp-logo" size={14} aria-hidden />
                                  </a>
                                </>
                              ) : null
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
              </section>
            );
          })}
        </div>
      </div>
      {open ? <TaskModal presetBucket={presetBucket} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

