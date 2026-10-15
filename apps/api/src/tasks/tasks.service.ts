import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { TODAY } from "@wedom/shared";
import { writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { requireTenantId } from "../common/tenant";
import type { CreateTaskDto } from "./create-task.dto";

@Injectable()
export class TasksService {
  async list(): Promise<unknown> {
    const rows = await prisma.workTask.findMany({ orderBy: [{ dueDate: "asc" }, { id: "asc" }] });
    return toPlain(rows);
  }

  /** demoStore.toggleTask: flips done. */
  async toggle(id: string, actor: string): Promise<unknown> {
    const tenantId = await requireTenantId();
    return prisma.$transaction(async (tx) => {
      const task = await tx.workTask.findUnique({ where: { id } });
      if (!task) throw new NotFoundException("Task not found");
      const row = await tx.workTask.update({ where: { id }, data: { done: !task.done } });
      await writeAudit(tx, tenantId, actor, "toggle_task", "task", id, row.done ? "done" : "open");
      return toPlain(row);
    });
  }

  /** demoStore.addTask: new task due today, assigned to the director, shown first (id sorts before the seeded tk-N). */
  async add(body: CreateTaskDto, actor: string): Promise<unknown> {
    const tenantId = await requireTenantId();
    const inverse = (9_999_999_999_999 - Date.now()).toString(36).padStart(9, "0");
    const id = `tk-0-${inverse}${Math.random().toString(36).slice(2, 5)}`;
    return prisma.$transaction(async (tx) => {
      const row = await tx.workTask.create({
        data: {
          id, tenantId, title: body.title, category: body.category, bucket: body.bucket, dueDate: TODAY, done: false,
          projectId: body.projectId || null, blockId: null, phone: body.phone || null, assigneeId: "emp-dir", mine: true,
        },
      });
      await writeAudit(tx, tenantId, actor, "add_task", "task", id, body.title);
      return toPlain(row);
    });
  }
}
