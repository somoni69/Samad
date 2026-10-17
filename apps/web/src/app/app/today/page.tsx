"use client";

import { useState } from "react";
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
  const can = useCan("today");
  const [scope, setScope] = useState<"mine" | "all">("all");
  const [showDone, setShowDone] = useState(true);
  const [open, setOpen] = useState(false);
  const taskMeta = useTaskMeta();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overBucket, setOverBucket] = useState<TaskBucket | null>(null);

  const scoped = state.tasks.filter((task) => scope === "all" || task.mine);
  const visible = scoped.filter((task) => showDone || !task.done);
  const doneCount = scoped.filter((task) => task.done).length;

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
          { label: "В работе", value: String(scoped.filter((task) => !task.done).length) },
          { label: "Просрочено", value: String(visible.filter((task) => task.bucket === "overdue").length) },
          { label: "На сегодня", value: String(visible.filter((task) => task.bucket === "today").length) },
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
          {scope === "mine" ? "Только задачи с отметкой «мои»." : "Все задачи демо-контура."}{" "}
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
                <div className={`mb-2 flex items-center justify-between text-[12px] font-medium ${bucket.id === "overdue" ? "text-[#7F1D1D]" : "text-secondary"}`}>
                  <span>{bucket.label}</span>
                  <span className="num text-ink">{items.length}</span>
                </div>
                <div className="flex flex-col gap-2">
                  {items.length === 0 ? (
                    <div className="border border-line bg-surface px-2 py-4 text-center text-[12px] text-muted" style={{ borderRadius: 6 }}>
                      Нет задач
                    </div>
                  ) : (
                    items.map((task) => {
                      const projectName = task.projectId ? (projectById(state, task.projectId)?.name ?? "Объект не найден") : "Без объекта";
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
                          className={`cursor-grab transition-opacity duration-[120ms] active:cursor-grabbing ${dragId === task.id ? "opacity-40" : ""}`}
                        >
                        <Panel className="p-2">
                          <div className="flex items-start gap-2">
                            <input
                              type="checkbox"
                              className="mt-0.5 h-4 w-4 accent-[#2B5ED3]"
                              checked={task.done}
                              disabled={!can.edit}
                              aria-label={task.done ? `Вернуть: ${task.title}` : `Выполнена: ${task.title}`}
                              onChange={async () => {
                                await run(actions.toggleTask(task.id));
                              }}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-[12px] text-secondary">{CATEGORY_LABEL[task.category]}</div>
                              <div className={task.done ? "text-[13px] text-muted line-through" : "text-[13px] font-medium text-ink"}>
                                {task.title}
                              </div>
                              <div className="mt-1 text-[12px] text-secondary">{projectName}</div>
                              <div className="num mt-1 text-[12px] text-secondary">{formatDate(task.dueDate)}</div>
                              {task.phone ? (
                                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                                  <a href={telHref(task.phone)} className="num text-navy">
                                    {task.phone}
                                  </a>
                                  <a href={whatsappHref(task.phone)} className="text-navy" target="_blank" rel="noreferrer">
                                    WhatsApp
                                  </a>
                                </div>
                              ) : null}
                            </div>
                          </div>
                          <TaskExtras task={task} meta={taskMeta.byTask.get(task.id)?.data} save={taskMeta.save} canEdit={can.edit} />
                        </Panel>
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
        {error ? <p className="text-[12px] text-[#7F1D1D]">{error}</p> : null}
      </div>
    </Modal>
  );
}
