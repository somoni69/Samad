import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { toPlain } from "../common/plain";

@Injectable()
export class LeadsService {
  async list(): Promise<unknown> {
    const rows = await prisma.lead.findMany({ orderBy: [{ clientName: "asc" }, { id: "asc" }], include: { notes: { orderBy: { at: "desc" } } } });
    return toPlain(rows);
  }
}
