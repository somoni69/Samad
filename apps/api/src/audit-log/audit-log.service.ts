import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { toPlain } from "../common/plain";

@Injectable()
export class AuditLogService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.auditLog.findMany({ where: { tenantId }, orderBy: [{ at: "desc" }, { id: "desc" }] });
    return toPlain(rows);
  }
}
