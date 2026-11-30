"use client";

import { useState } from "react";
import type { DemoState, TaskBucket, TaskCategory } from "@wedom/shared";
import { Alert, Button, Modal, SelectField, TextField, focusFirstInvalid } from "@wedom/ui";
import { run } from "@/lib/action-feedback";
import { useDemo, useDemoActions } from "@/lib/use-demo";

type Task = DemoState["tasks"][number];

export const TASK_CATEGORY_LABEL: Record<TaskCategory, string> = {
  schedule: "График стройки",
  reminder: "Напоминание",
  housing: "Заявка жильца",
  installment_call: "Звонок по рассрочке",
};

export const TASK_BUCKET_LABEL: Record<TaskBucket, string> = {
  overdue: "Просрочено",
  today: "Сегодня",
  tomorrow: "Завтра",
  week: "На этой неделе",
  next_week: "На следующей неделе",
  later: "Позже",
};

const BUCKETS: TaskBucket[] = ["overdue", "today", "tomorrow", "week", "next_week", "later"];

/** One form for both creating and fixing a task: pass `task` to edit its title, column, object, assignee or phone. */
export function TaskModal({ presetBucket, task, onClose }: { presetBucket?: TaskBucket; task?: Task; onClose: () => void }) {
  const state = useDemo();
  const actions = useDemoActions();
  const editing = Boolean(task);
  const [title, setTitle] = useState(task?.title ?? "");
  const [category, setCategory] = useState<TaskCategory>(task?.category ?? "reminder");
  const [bucket, setBucket] = useState<TaskBucket>(task?.bucket ?? presetBucket ?? "today");
  const [projectId, setProjectId] = useState(task?.projectId ?? "");
  const [phone, setPhone] = useState(task?.phone ?? "");
  const [assigneeId, setAssigneeId] = useState(
    task?.assigneeId ?? state.users.find((user) => user.id === state.sessionUserId)?.employeeId ?? state.employees.find((employee) => employee.status === "active")?.id ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [titleError, setTitleError] = useState("");

  async function submit() {
    if (saving) return;
    if (!title.trim()) {
      setTitleError("Укажите, что нужно сделать");
      focusFirstInvalid();
      return;
    }
    setSaving(true);
    const result = task
      ? await actions.editTask(task.id, {
          title: title.trim(),
          category,
          bucket,
          projectId: projectId || "",
          phone: phone.trim(),
          assigneeId,
        })
      : await actions.addTask({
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
      title={editing ? "Изменить задачу" : "Новая задача"}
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
        <TextField label="Название" value={title} error={titleError} onChange={(event) => { setTitle(event.target.value); setTitleError(""); }} autoFocus />
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField label="Категория" value={category} onChange={(event) => setCategory(event.target.value as TaskCategory)}>
            {(Object.keys(TASK_CATEGORY_LABEL) as TaskCategory[]).map((id) => (
              <option key={id} value={id}>
                {TASK_CATEGORY_LABEL[id]}
              </option>
            ))}
          </SelectField>
          <SelectField label="Срок" value={bucket} onChange={(event) => setBucket(event.target.value as TaskBucket)}>
            {BUCKETS.map((id) => (
              <option key={id} value={id}>
                {TASK_BUCKET_LABEL[id]}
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
        {error ? <Alert>{error}</Alert> : null}
      </div>
    </Modal>
  );
}
