"use client";

import { useState, type DragEvent } from "react";
import { Building2, CalendarDays, MessageCircle, Phone } from "lucide-react";
import {
  formatDate,
  projectById,
  telHref,
  whatsappHref,
  type TaskBucket,
  type TaskCategory,
} from "@wedom/shared";
import { Button, FilterBar, KpiGrid, Modal, PageHeader, Panel, SelectField, Tabs, TextField } from "@wedom/ui";
import { TaskExtras, useTaskMeta } from "@/features/tasks/task-extras";
import { run } from "@/lib/action-feedback";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { useDataMode } from "@/lib/data-mode";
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

const CATEGORY_LABEL: Record<TaskCategory, string> = {
  schedule: "График стройки",
  reminder: "Напоминание",
  housing: "Заявка жильца",
  installment_call: "Звонок по рассрочке",
};

const BUCKET_LABEL: Record<TaskBucket, string> = {
  overdue: "Просрочено",
  today: "Сегодня",
  tomorrow: "Завтра",
  week: "На этой неделе",
  next_week: "На следующей неделе",
  later: "Позже",
};

const BUCKETS: TaskBucket[] = ["overdue", "today", "tomorrow", "week", "next_week", "later"];

export default function TodayPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const live = useDataMode() === "live";
  const can = useCan("today");
  const [scope, setScope] = useState<"mine" | "all">("all");
  const [showDone, setShowDone] = useState(false);
  const [open, setOpen] = useState(false);
  const [presetBucket, setPresetBucket] = useState<TaskBucket>("today");
  const [collapsed, toggleBucket] = useStickyList<TaskBucket>("wedom.today.collapsed", COLLAPSIBLE_BUCKETS);
  const taskMeta = useTaskMeta();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overBucket, setOverBucket] = useState<TaskBucket | null>(null);

  const scoped = state.tasks.filter((task) => scope === "all" || task.mine);
  const visible = scoped.filter((task) => showDone || !task.done);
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
      </FilterBar>
      <div className="overflow-x-auto">
        <div
          className="grid gap-2"
          style={{
            gridTemplateColumns: BUCKETS.map((bucket) => (collapsed.includes(bucket) ? "44px" : "minmax(216px, 1fr)")).join(" "),
            minWidth: 216 * (BUCKETS.length - collapsed.length) + 44 * collapsed.length,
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
            if (collapsed.includes(bucket)) {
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
                  aria-label={`Развернуть колонку ${BUCKET_LABEL[bucket]}`}
                  title="Развернуть"
                  className="flex min-h-40 flex-col items-center gap-2 border border-line bg-surface py-2 text-[13px] text-ink hover:bg-canvas"
                  style={{ borderRadius: 2, borderTop: `2px solid ${BUCKET_MARK[bucket]}` }}
                >
                  <span className="num text-secondary">{items.length}</span>
                  <span className="font-medium" style={{ writingMode: "vertical-rl" }}>
                    {BUCKET_LABEL[bucket]}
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
                    <h2 className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{BUCKET_LABEL[bucket]}</h2>
                    <span className="num text-[12px] text-secondary">{items.length}</span>
                    {can.create ? (
                      <button
                        type="button"
                        aria-label={`Добавить задачу в колонку ${BUCKET_LABEL[bucket]}`}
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
                    {COLLAPSIBLE_BUCKETS.includes(bucket) ? (
                      <button
                        type="button"
                        aria-label={`Свернуть колонку ${BUCKET_LABEL[bucket]}`}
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
                              {CATEGORY_LABEL[task.category]}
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
                          <TaskExtras task={task} meta={taskMeta.byTask.get(task.id)?.data} save={taskMeta.save} canEdit={can.edit} />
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

function TaskModal({ presetBucket, onClose }: { presetBucket: TaskBucket; onClose: () => void }) {
  const state = useDemo();
  const actions = useDemoActions();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<TaskCategory>("reminder");
  const [bucket, setBucket] = useState<TaskBucket>(presetBucket);
  const [projectId, setProjectId] = useState("");
  const [phone, setPhone] = useState("");
  const [assigneeId, setAssigneeId] = useState(
    state.users.find((user) => user.id === state.sessionUserId)?.employeeId ?? state.employees.find((employee) => employee.status === "active")?.id ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (saving) return;
    if (!title.trim()) {
      setError("Укажите название задачи.");
      return;
    }
    setSaving(true);
    const result = await actions.addTask({
      title: title.trim(),
      category,
      bucket,
      projectId: projectId || undefined,
      phone: phone.trim() || undefined,
      assigneeId: assigneeId || undefined,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    onClose();
  }

  return (
    <Modal
      open
      title="Новая задача"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" disabled={saving} onClick={submit}>
            {saving ? "Сохраняю…" : "Сохранить"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <TextField label="Название" value={title} onChange={(event) => setTitle(event.target.value)} autoFocus />
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField label="Категория" value={category} onChange={(event) => setCategory(event.target.value as TaskCategory)}>
            {(Object.keys(CATEGORY_LABEL) as TaskCategory[]).map((id) => (
              <option key={id} value={id}>
                {CATEGORY_LABEL[id]}
              </option>
            ))}
          </SelectField>
          <SelectField label="Срок" value={bucket} onChange={(event) => setBucket(event.target.value as TaskBucket)}>
            {BUCKETS.map((id) => (
              <option key={id} value={id}>
                {BUCKET_LABEL[id]}
              </option>
            ))}
          </SelectField>
        </div>
        <SelectField label="Объект" value={projectId} onChange={(event) => setProjectId(event.target.value)}>
          <option value="">Без объекта</option>
          {state.projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Исполнитель" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
          {state.employees
            .filter((employee) => employee.status === "active")
            .map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.fullName}
              </option>
            ))}
        </SelectField>
        <TextField label="Телефон" className="num" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+992" />
        {error ? <p className="text-[12px] text-bad-ink" role="alert">{error}</p> : null}
      </div>
    </Modal>
  );
}
