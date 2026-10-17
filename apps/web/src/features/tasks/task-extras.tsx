"use client";

import { useState } from "react";
import type { DemoState, TaskBucket } from "@wedom/shared";
import { Button, Select, SelectField } from "@wedom/ui";
import { run } from "@/lib/action-feedback";
import { scanObjectUrl, uploadScan, useRecords, type RecordRow } from "@/lib/records";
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
  return { byTask, save: records.save };
}

/** Start / progress / 100% / repeat / attachments for one task card. Extras live in task_meta records, the task itself stays in the task store. */
export function TaskExtras({
  task,
  meta,
  save,
  canEdit = true,
}: {
  task: Task;
  meta?: TaskMeta;
  save: (data: TaskMeta, key?: string) => Promise<void>;
  canEdit?: boolean;
}) {
  const state = useDemo();
  const actions = useDemoActions();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const current: TaskMeta = { taskId: task.id, ...EMPTY, ...meta };
  const employees = state.employees.filter((employee) => employee.status === "active");
  const write = (patch: Partial<TaskMeta>) => save({ ...current, ...patch }, task.id).catch((failure) => setError(failure instanceof Error ? failure.message : "Не удалось сохранить"));

  async function attach(files: FileList | null) {
    if (!files?.length) return;
    const added: TaskMeta["files"] = [];
    for (const file of Array.from(files).slice(0, 3)) {
      const result = await uploadScan(file);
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
    if (current.repeat !== "none") {
      await run(actions.addTask({ title: task.title, category: task.category, bucket: NEXT_BUCKET[current.repeat], projectId: task.projectId ?? undefined, phone: task.phone ?? undefined, assigneeId: task.assigneeId }));
    }
  }

  const small = "h-11 min-w-11 border border-line bg-surface px-2 text-[12px] text-ink hover:bg-canvas md:h-7";
  return (
    <div className="mt-2 border-t border-line pt-2" onClick={(event) => event.stopPropagation()}>
      {current.started || task.done ? (
        <div className="mb-1.5" role="progressbar" aria-valuenow={task.done ? 100 : current.progress} aria-valuemin={0} aria-valuemax={100} aria-label="Готовность задачи">
          <div className="h-1.5 w-full bg-canvas" style={{ borderRadius: 3 }}>
            <div className="h-1.5 bg-navy" style={{ width: `${task.done ? 100 : current.progress}%`, borderRadius: 3 }} />
          </div>
          <div className="num mt-0.5 text-[11px] text-secondary">{task.done ? 100 : current.progress}%</div>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-1">
        {!current.started && !task.done ? (
          <button type="button" className={small} style={{ borderRadius: 4 }} onClick={() => write({ started: true, progress: 10 })}>
            Начали
          </button>
        ) : null}
        {current.started && !task.done ? (
          <Select size="sm" aria-label="Готовность" value={current.progress} onChange={(event) => write({ progress: Number(event.target.value) })} className="min-w-[4.5rem]">
            {[10, 25, 50, 75, 90].map((value) => (
              <option key={value} value={value}>
                {value}%
              </option>
            ))}
          </Select>
        ) : null}
        {!task.done && canEdit ? (
          <button type="button" className={`${small} !border-navy text-navy`} style={{ borderRadius: 4 }} onClick={finish}>
            Готово 100%
          </button>
        ) : null}
        <button type="button" className={small} style={{ borderRadius: 4 }} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          Ещё{current.files.length ? ` · ${current.files.length}` : ""}
        </button>
      </div>
      {open ? (
        <div className="mt-1.5 grid gap-1.5 text-[12px]">
          <SelectField
            label="Исполнитель"
            value={task.assigneeId}
            disabled={!canEdit}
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
          <label className="grid gap-0.5 text-secondary">
            Вложения (PDF, PNG, JPEG, WebP)
            <input type="file" multiple accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(event) => void attach(event.target.files)} className="text-[12px] file:mr-2 file:h-9 md:file:h-7 file:border file:border-line file:bg-surface file:px-2" />
          </label>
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
          {error ? <span className="text-[#7F1D1D]">{error}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
