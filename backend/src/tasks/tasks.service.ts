import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { bucketDueDate, taskBucketForDate, type TaskBucket } from "@wedom/shared";
import { todayIso } from "../common/clock";
import type { AuthUser } from "../auth/auth-user";
import { writeAudit } from "../common/ledger";
import { notify, userOfEmployee } from "../common/notify";
import { toPlain } from "../common/plain";
import { ownedEmployee, ownedProject, ownedTask, type Db } from "../common/tenant-scope";
import type { CreateTaskDto } from "./create-task.dto";
import type { UpdateTaskDto } from "./update-task.dto";

/** The employee behind a signed-in user: a task assigned to them is «моя». */
async function employeeIdOf(db: Db, userId: string): Promise<string | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { employeeId: true } });
  return user?.employeeId ?? null;
}

/** Сроки задачи словами — для журнала действий. */
const BUCKET_WORDS: Record<string, string> = {
  overdue: "просрочено",
  today: "на сегодня",
  tomorrow: "на завтра",
  week: "на этой неделе",
  next_week: "на следующей неделе",
  later: "позже",
};

@Injectable()
export class TasksService {
  async list(tenantId: string, userId: string): Promise<unknown> {
    const [rows, viewerId] = await Promise.all([
      prisma.workTask.findMany({ where: { tenantId }, orderBy: [{ dueDate: "asc" }, { id: "asc" }] }),
      employeeIdOf(prisma, userId),
    ]);
    // The stored bucket is the column the task was placed in; time moves open tasks between columns.
    // "Mine" is viewer-specific, so it must never come from the row that was written by another user.
    const today = todayIso();
    return toPlain(rows.map((row) => ({
      ...row,
      bucket: row.done ? row.bucket : taskBucketForDate(today, row.dueDate),
      mine: Boolean(viewerId && row.assigneeId === viewerId),
    })));
  }

  /** Drag between deadline columns moves the due date. */
  async move(tenantId: string, id: string, bucket: string, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      await ownedTask(tx, tenantId, id);
      const row = await tx.workTask.update({
        where: { id },
        data: { bucket, dueDate: bucketDueDate(todayIso(), bucket as TaskBucket) },
      });
      await writeAudit(tx, tenantId, actor, "move_task", "task", id, `${row.title}: ${BUCKET_WORDS[bucket] ?? bucket}`);
      return toPlain(row);
    });
  }

  /** Flips done. */
  async toggle(tenantId: string, id: string, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      await ownedTask(tx, tenantId, id);
      const task = await tx.workTask.findUniqueOrThrow({ where: { id } });
      const row = await tx.workTask.update({ where: { id }, data: { done: !task.done } });
      await writeAudit(tx, tenantId, actor, "toggle_task", "task", id, `${row.title}: ${row.done ? "выполнена" : "снова открыта"}`);
      return toPlain(row);
    });
  }

  /** The due date follows the bucket the card was dropped into. */
  async add(tenantId: string, body: CreateTaskDto, actor: AuthUser): Promise<unknown> {
    // The id sorts before the seeded tk-N rows, so a new task shows first in its column.
    const inverse = (9_999_999_999_999 - Date.now()).toString(36).padStart(9, "0");
    const id = `tk-0-${inverse}${Math.random().toString(36).slice(2, 5)}`;
    return prisma.$transaction(async (tx) => {
      const requested = body.assigneeId?.trim() ?? "";
      if (requested) await ownedEmployee(tx, tenantId, requested);
      if (body.projectId) await ownedProject(tx, tenantId, body.projectId);
      // No explicit assignee: the task goes to the signed-in employee, else to the tenant's first active one.
      const actorEmployeeId = await employeeIdOf(tx, actor.id);
      const assigneeId = requested
        || actorEmployeeId
        || (await tx.employee.findFirst({ where: { tenantId, status: "active" }, orderBy: { id: "asc" }, select: { id: true } }))?.id
        || "";
      const mine = assigneeId !== "" && assigneeId === actorEmployeeId;
      const row = await tx.workTask.create({
        data: {
          id, tenantId, title: body.title, category: body.category, bucket: body.bucket,
          dueDate: bucketDueDate(todayIso(), body.bucket as TaskBucket), done: false,
          projectId: body.projectId || null, blockId: null, phone: body.phone || null,
          assigneeId, mine,
        },
      });
      await writeAudit(tx, tenantId, actor.name, "add_task", "task", id, body.title);
      const audience = assigneeId ? (await userOfEmployee(tx, assigneeId)).filter((entry) => entry !== `user:${actor.id}`) : [];
      if (audience.length > 0) {
        await notify(tx, tenantId, { author: actor.name, title: "Назначена задача", body: body.title, href: "/crm/today", audience });
      }
      return toPlain(row);
    });
  }

  /** Reassignment with an audit row and a notification to the new assignee. */
  async assign(tenantId: string, id: string, assigneeId: string, actor: AuthUser): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      await ownedTask(tx, tenantId, id);
      const employee = await ownedEmployee(tx, tenantId, assigneeId);
      const row = await tx.workTask.update({
        where: { id },
        data: { assigneeId, mine: assigneeId === (await employeeIdOf(tx, actor.id)) },
      });
      await writeAudit(tx, tenantId, actor.name, "assign_task", "task", id, employee.fullName);
      const audience = (await userOfEmployee(tx, assigneeId)).filter((entry) => entry !== `user:${actor.id}`);
      if (audience.length > 0) {
        await notify(tx, tenantId, { author: actor.name, title: "Назначена задача", body: row.title, href: "/crm/today", audience });
      }
      return toPlain(row);
    });
  }

  /** Fixes a typo or moves the task to another column; the due date follows the bucket. */
  async update(tenantId: string, id: string, body: UpdateTaskDto, actor: AuthUser): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const current = await ownedTask(tx, tenantId, id);
      const data: Record<string, unknown> = {};
      if (body.title !== undefined) data.title = body.title;
      if (body.category !== undefined) data.category = body.category;
      if (body.bucket !== undefined) {
        data.bucket = body.bucket;
        if (!current.done) data.dueDate = bucketDueDate(todayIso(), body.bucket as TaskBucket);
      }
      if (body.projectId !== undefined) {
        if (body.projectId) await ownedProject(tx, tenantId, body.projectId);
        data.projectId = body.projectId || null;
      }
      if (body.phone !== undefined) data.phone = body.phone || null;
      if (body.assigneeId !== undefined && body.assigneeId !== "") {
        const employee = await ownedEmployee(tx, tenantId, body.assigneeId);
        data.assigneeId = body.assigneeId;
        data.mine = body.assigneeId === (await employeeIdOf(tx, actor.id));
        const audience = (await userOfEmployee(tx, body.assigneeId)).filter((entry) => entry !== `user:${actor.id}`);
        const title = (data.title as string) ?? current.title;
        if (audience.length > 0) {
          await notify(tx, tenantId, { author: actor.name, title: "Назначена задача", body: title, href: "/crm/today", audience });
        }
      }
      const row = await tx.workTask.update({ where: { id }, data });
      await writeAudit(tx, tenantId, actor.name, "edit_task", "task", id, String(data.title ?? current.title));
      return toPlain(row);
    });
  }

  /** Deletes the task together with its extras record so no orphan files metadata stays. */
  async remove(tenantId: string, id: string, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const task = await ownedTask(tx, tenantId, id);
      await tx.appRecord.deleteMany({ where: { tenantId, kind: "task_meta", key: id } });
      await tx.workTask.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_task", "task", id, task.title);
      return { ok: true };
    });
  }
}
