import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { toPlain } from "../common/plain";

@Injectable()
export class AuditLogService {
  async list(): Promise<unknown> {
    const rows = await prisma.auditLog.findMany({ orderBy: [{ at: "desc" }, { id: "desc" }] });
    return toPlain(rows);
  }
}
