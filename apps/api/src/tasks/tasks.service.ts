import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { toPlain } from "../common/plain";

@Injectable()
export class TasksService {
  async list(): Promise<unknown> {
    const rows = await prisma.workTask.findMany({ orderBy: [{ dueDate: "asc" }, { id: "asc" }] });
    return toPlain(rows);
  }
}
