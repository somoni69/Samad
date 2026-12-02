import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { AUDIT_LIST_LIMIT } from "@wedom/shared";
import { toPlain } from "../common/plain";

@Injectable()
export class AuditLogService {
  /** The newest AUDIT_LIST_LIMIT steps: the journal only grows and is loaded on every sign-in. */
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.auditLog.findMany({ where: { tenantId }, orderBy: [{ at: "desc" }, { id: "desc" }], take: AUDIT_LIST_LIMIT });
    return toPlain(rows);
  }
}
