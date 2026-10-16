import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import { prisma, type Prisma } from "@wedom/db";
import type { AuthUser } from "../auth/auth-user";
import { writeAudit } from "../common/ledger";
import { newSeqId } from "../common/ids";
import { toPlain } from "../common/plain";
import { requireTenantId } from "../common/tenant";

/** kind -> roles allowed to write (empty = every signed-in user). Reading is open to all signed-in users. */
const KINDS: Record<string, string[]> = {
  permissions: ["director"],
  online_payment: [],
  campaign: [],
  link: [],
  task_meta: [],
  client_scan: [],
};

@Injectable()
export class RecordsService {
  private check(kind: string, user?: AuthUser) {
    if (!(kind in KINDS)) throw new BadRequestException("Unknown record kind");
    if (user && KINDS[kind].length > 0 && !KINDS[kind].includes(user.role)) throw new ForbiddenException("Only a director can change this");
  }

  async list(kind: string): Promise<unknown> {
    this.check(kind);
    const tenantId = await requireTenantId();
    const rows = await prisma.appRecord.findMany({ where: { tenantId, kind }, orderBy: { createdAt: "asc" } });
    return toPlain(rows.map((row) => ({ id: row.id, key: row.key, data: row.data, createdBy: row.createdBy, createdAt: row.createdAt, updatedAt: row.updatedAt })));
  }

  /** Upsert by (kind, key); a missing key creates a new record. */
  async save(kind: string, key: string | undefined, data: unknown, user: AuthUser): Promise<unknown> {
    this.check(kind, user);
    if (JSON.stringify(data ?? null).length > 60_000) throw new BadRequestException("Record is too large");
    const tenantId = await requireTenantId();
    const recordKey = key || newSeqId("rk");
    return prisma.$transaction(async (tx) => {
      const existing = await tx.appRecord.findUnique({ where: { tenantId_kind_key: { tenantId, kind, key: recordKey } } });
      const json = data as Prisma.InputJsonValue;
      const row = existing
        ? await tx.appRecord.update({ where: { id: existing.id }, data: { data: json } })
        : await tx.appRecord.create({ data: { id: newSeqId("ar"), tenantId, kind, key: recordKey, data: json, createdBy: user.name } });
      await writeAudit(tx, tenantId, user.name, existing ? "update_record" : "add_record", kind, recordKey, null);
      return toPlain({ id: row.id, key: row.key, data: row.data, createdBy: row.createdBy, createdAt: row.createdAt, updatedAt: row.updatedAt });
    });
  }
}
