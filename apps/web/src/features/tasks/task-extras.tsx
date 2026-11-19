"use client";

import { useState, type ReactNode } from "react";
import { Icon } from "@/components/icons/icon";
import type { DemoState, TaskBucket } from "@wedom/shared";
import { Button, FileField, Select, SelectField } from "@wedom/ui";
import { TaskModal } from "@/features/tasks/task-modal";
import { run } from "@/lib/action-feedback";
import { scanObjectUrl, uploadScan, useRecords, type RecordRow } from "@/lib/records";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";

export type TaskMeta = {
  taskId: string;
  started: boolean;
  progress: number;
  repeat: "none" | "daily" | "weekly" | "monthly";
  files: { name: string; original: string }[];
};

type Task = DemoState["tasks"][number];

const EMPTY: Omit<TaskMeta, "taskId"> = { started: false, progress: 0, repeat: "none", files: [] };
const REPEAT_LABEL: Record<TaskMeta["repeat"], string> = { none: "Не повторять", daily: "Каждый день", weekly: "Каждую неделю", monthly: "Каждый месяц" };
const NEXT_BUCKET: Record<Exclude<TaskMeta["repeat"], "none">, TaskBucket> = { daily: "tomorrow", weekly: "next_week", monthly: "later" };

export function useTaskMeta() {
  const records = useRecords<TaskMeta>("task_meta");
  const byTask = new Map<string, RecordRow<TaskMeta>>();
  for (const row of records.items) byTask.set(row.data.taskId, row);
  return { byTask, save: records.save, reload: records.reload };
}

/** Start / progress / 100% / repeat / attachments for one task card. Extras live in task_meta records, the task itself stays in the task store. */
export function TaskExtras({
  task,
  meta,
  save,
  reload,
  canEdit = true,
  leading,
}: {
  task: Task;
  meta?: TaskMeta;
  save: (data: TaskMeta, key?: string) => Promise<void>;
  reload?: () => Promise<void>;
  canEdit?: boolean;
  /** Слева в нижней строке карточки — телефон и WhatsApp. */
  leading?: ReactNode;
}) {
  const state = useDemo();
  const actions = useDemoActions();
  const canTask = useCan("today");
  const mayEdit = canEdit && canTask.edit;
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const current: TaskMeta = { taskId: task.id, ...EMPTY, ...meta };
  const employees = state.employees.filter((employee) => employee.status === "active");
  const write = (patch: Partial<TaskMeta>) => save({ ...current, ...patch }, task.id).catch((failure) => setError(failure instanceof Error ? failure.message : "Не удалось сохранить"));

  async function attach(files: FileList | null) {
    if (!files?.length) return;
    const added: TaskMeta["files"] = [];
    for (const file of Array.from(files).slice(0, 3)) {
      const result = await uploadScan(file, "task");
      if ("name" in result) added.push({ name: result.name, original: file.name });
      else setError(result.error);
    }
    if (added.length) await write({ files: [...current.files, ...added].slice(0, 6) });
  }

  async function finish() {
    void write({ started: true, progress: 100 });
    if (!task.done) {
      const closed = await run(actions.toggleTask(task.id));
      if (!closed.ok) return;
    }
    if (current.repeat !== "none" && canTask.create) {
      await run(actions.addTask({ title: task.title, category: task.category, bucket: NEXT_BUCKET[current.repeat], projectId: task.projectId ?? undefined, phone: task.phone ?? undefined, assigneeId: task.assigneeId }));
    }
  }

  const small = "inline-flex h-11 min-w-11 items-center justify-center rounded-ctl border border-line bg-surface px-2.5 md:min-w-0 md:px-2 text-[12px] font-medium text-secondary transition-[background-color,border-color,color,transform] duration-[var(--motion-fast)] ease-out hover:border-strong hover:bg-canvas hover:text-ink active:scale-[0.97] md:h-7";
  const percent = task.done ? 100 : current.progress;
  return (
    <div className="mt-1.5" onClick={(event) => event.stopPropagation()}>
      {current.started || task.done ? (
        <div className="mb-2.5 flex items-center gap-2" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Готовность задачи">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle">
            <div
              className={`h-full w-full origin-left rounded-full transition-transform duration-300 ease-out ${percent === 100 ? "bg-ok" : "bg-navy"}`}
              style={{ transform: `scaleX(${percent / 100})` }}
            />
          </div>
          <span className="num w-9 text-right text-[12px] text-secondary">{percent}%</span>
        </div>
      ) : null}
      <div className="-mb-1 -mr-1.5 flex flex-wrap items-center gap-1">
        <div className="mr-auto flex min-w-0 items-center gap-0.5">{leading}</div>
        {current.started && !task.done && mayEdit ? (
          <Select size="sm" aria-label="Готовность" value={current.progress} onChange={(event) => write({ progress: Number(event.target.value) })} className="min-w-[4.5rem]">
            {[10, 25, 50, 75, 90, 100].map((value) => (
              <option key={value} value={value}>
                {value}%
              </option>
            ))}
          </Select>
        ) : null}
        <button type="button" className="task-icon-btn" aria-expanded={open} aria-label="Ещё" title="Ещё" onClick={() => setOpen((value) => !value)}>
          {current.files.length ? <span className="num">{current.files.length}</span> : null}
          <Icon name="dots-three" weight="bold" size={16} aria-hidden />
        </button>
      </div>
      {open ? (
        <div className="mt-2 grid gap-1.5 border-t border-line pt-2.5 text-[12px]">
          {mayEdit && !task.done ? (
            <div className="flex flex-wrap gap-1.5">
            {!current.started && !task.done && mayEdit ? (
              <button type="button" className={small} onClick={() => write({ started: true, progress: 10 })}>
                Начать
              </button>
            ) : null}
            {!task.done && mayEdit ? (
              <button type="button" className={`${small} !border-tint-line !bg-tint !text-navy-hover hover:!border-navy hover:!bg-subtle`} onClick={finish}>
                Готово
              </button>
            ) : null}
            </div>
          ) : null}
          {mayEdit ? (
            confirmDelete ? (
              <span className="flex items-center gap-1.5">
                <span className="min-w-0 flex-1">Удалить задачу?</span>
                <Button
                  variant="danger"
                  className="h-7 px-2 text-[12px]"
                  onClick={async () => {
                    const result = await run(actions.removeTask(task.id));
                    if (result.ok) await reload?.();
                  }}
                >
                  Удалить
                </Button>
                <Button className="h-7 px-2 text-[12px]" onClick={() => setConfirmDelete(false)}>
                  Нет
                </Button>
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <button type="button" className={small} onClick={() => setEditing(true)}>
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name="pencil-simple" size={11} aria-hidden />
                    Изменить
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Удалить задачу: ${task.title}`}
                  title="Удалить"
                  className={`${small} hover:!border-bad hover:!bg-bad-bg hover:!text-bad-ink`}
                  onClick={() => setConfirmDelete(true)}
                >
                  <Icon name="trash" size={11} aria-hidden />
                </button>
              </span>
            )
          ) : null}
          <SelectField
            label="Исполнитель"
            value={task.assigneeId}
            disabled={!mayEdit}
            onChange={async (event) => {
              await run(actions.assignTask(task.id, event.target.value));
            }}
          >
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.fullName}
              </option>
            ))}
          </SelectField>
          {mayEdit && canTask.create ? (
            <>
              <label className="grid gap-0.5 text-secondary">
                Повтор
                <Select size="sm" value={current.repeat} onChange={(event) => write({ repeat: event.target.value as TaskMeta["repeat"] })} className="w-full">
                  {(Object.keys(REPEAT_LABEL) as TaskMeta["repeat"][]).map((id) => (
                    <option key={id} value={id}>
                      {REPEAT_LABEL[id]}
                    </option>
                  ))}
                </Select>
              </label>
              {current.repeat !== "none" ? <span className="text-muted">После «Готово 100%» создастся следующая задача.</span> : null}
            </>
          ) : null}
          {mayEdit ? (
            <FileField
              label="Вложения (PDF, PNG, JPEG, WebP)"
              text="Прикрепить файлы"
              multiple
              accept="image/png,image/jpeg,image/webp,application/pdf"
              onChange={(event) => void attach(event.target.files)}
            />
          ) : null}
          {current.files.length ? (
            <div className="flex flex-wrap gap-1">
              {current.files.map((file) => (
                <Button
                  key={file.name}
                  variant="secondary"
                  className="h-11 px-2 md:h-7"
                  onClick={async () => {
                    const url = await scanObjectUrl(file.name);
                    if (url) window.open(url, "_blank", "noopener");
                  }}
                >
                  {file.original.slice(0, 22)}
                </Button>
              ))}
            </div>
          ) : null}
          {error ? <span className="text-bad-ink" role="alert">{error}</span> : null}
        </div>
      ) : null}
      {editing ? <TaskModal task={task} onClose={() => setEditing(false)} /> : null}
    </div>
  );
}
