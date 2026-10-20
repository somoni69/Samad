"use client";

import { useState } from "react";
import { Building2, CalendarDays, ClipboardList, MessageCircle, Phone } from "lucide-react";
import {
  formatDate,
  projectById,
  telHref,
  whatsappHref,
  type TaskBucket,
  type TaskCategory,
} from "@wedom/shared";
import { Button, FilterBar, KpiGrid, Modal, PageHeader, SelectField, Tabs, TextField } from "@wedom/ui";
import { TaskExtras, useTaskMeta } from "@/features/tasks/task-extras";
import { run } from "@/lib/action-feedback";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { useDataMode } from "@/lib/data-mode";

const BUCKETS: { id: TaskBucket; label: string }[] = [
  { id: "overdue", label: "ПРОСРОЧЕНО" },
  { id: "today", label: "СЕГОДНЯ" },
  { id: "tomorrow", label: "ЗАВТРА" },
  { id: "week", label: "НА ЭТОЙ НЕДЕЛЕ" },
  { id: "next_week", label: "НА СЛЕДУЮЩЕЙ НЕДЕЛЕ" },
  { id: "later", label: "ПОЗЖЕ" },
];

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

export default function TodayPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const live = useDataMode() === "live";
  const can = useCan("today");
  const [scope, setScope] = useState<"mine" | "all">("all");
  const [showDone, setShowDone] = useState(false);
  const [open, setOpen] = useState(false);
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
              <Button variant="primary" onClick={() => setOpen(true)}>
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
          {scope === "mine" ? "Только задачи с отметкой «мои»." : live ? "Все задачи компании." : "Все задачи демо-контура."}{" "}
          {showDone ? "Выполненные на доске." : "Выполненные скрыты."} Перетащите карточку в другую колонку, и срок перенесётся сам.
        </span>
      </FilterBar>
      <div className="overflow-x-auto pb-1">
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(6, minmax(200px, 1fr))", minWidth: 1200 }}>
          {BUCKETS.map((bucket) => {
            const items = visible
              .filter((task) => task.bucket === bucket.id)
              .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title, "ru"));
            return (
              <section
                key={bucket.id}
                aria-label={bucket.label}
                onDragOver={(event) => {
                  if (!dragId) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  setOverBucket(bucket.id);
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOverBucket((value) => (value === bucket.id ? null : value));
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const id = event.dataTransfer.getData("text/plain") || dragId;
                  const task = state.tasks.find((row) => row.id === id);
                  setDragId(null);
                  setOverBucket(null);
                  if (task && task.bucket !== bucket.id) void run(actions.moveTask(task.id, bucket.id));
                }}
                className={`min-h-24 p-1 transition-colors duration-[120ms] ${overBucket === bucket.id && dragId ? "border border-navy bg-tint" : "border border-transparent"}`}
                style={{ borderRadius: 6 }}
              >
                <div className={`mb-2.5 flex items-center justify-between px-0.5 text-[12px] font-semibold ${bucket.id === "overdue" ? "text-bad-ink" : "text-secondary"}`}>
                  <span>{bucket.label}</span>
                  <span className={`num min-w-5 rounded-full px-1.5 text-center text-[11px] font-medium leading-5 ${bucket.id === "overdue" && items.length ? "bg-bad-bg text-bad-ink" : "bg-subtle text-secondary"}`}>{items.length}</span>
                </div>
                <div className="flex flex-col gap-2">
                  {items.length === 0 ? (
                    <div className="flex flex-col items-center gap-1.5 border border-dashed border-line px-2 py-5 text-center text-[12px] text-muted" style={{ borderRadius: 8 }}>
                      <ClipboardList size={16} aria-hidden />
                      Нет задач
                    </div>
                  ) : (
                    items.map((task) => {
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
                          <div className="flex items-center justify-between gap-2">
                            <span className="task-chip" data-tone={task.category}>
                              <span className="min-w-0 truncate">{CATEGORY_LABEL[task.category]}</span>
                            </span>
                            <span className="task-chip num shrink-0" data-tone={overdue ? "overdue" : "date"}>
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
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      {open ? <TaskModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function TaskModal({ onClose }: { onClose: () => void }) {
  const state = useDemo();
  const actions = useDemoActions();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<TaskCategory>("reminder");
  const [bucket, setBucket] = useState<TaskBucket>("today");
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
            {BUCKETS.map((item) => (
              <option key={item.id} value={item.id}>
                {BUCKET_LABEL[item.id]}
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
        {error ? <p className="text-[12px] text-bad-ink">{error}</p> : null}
      </div>
    </Modal>
  );
}
