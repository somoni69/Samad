import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { toPlain } from "../common/plain";

@Injectable()
export class ConstructionService {
  async list(): Promise<unknown> {
    const rows = await prisma.constructionTask.findMany({ orderBy: [{ blockId: "asc" }, { plannedStart: "asc" }, { id: "asc" }] });
    return toPlain(rows);
  }
}
