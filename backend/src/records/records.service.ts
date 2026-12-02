import { randomBytes } from "node:crypto";
import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { prisma, type Prisma } from "@wedom/db";
import type { AuthUser } from "../auth/auth-user";
import { writeAudit } from "../common/ledger";
import { newSeqId } from "../common/ids";
import { invalidateMatrix } from "../common/permissions";
import { toPlain } from "../common/plain";

const LINK_KIND = "link";

/** Access per kind is decided by RecordPermissionGuard from the saved role matrix; this service only stores data. */
@Injectable()
export class RecordsService {
  async list(tenantId: string, kind: string): Promise<unknown> {
    const rows = await prisma.appRecord.findMany({ where: { tenantId, kind }, orderBy: { createdAt: "asc" } });
    return toPlain(rows.map((row) => ({ id: row.id, key: row.key, data: row.data, createdBy: row.createdBy, createdAt: row.createdAt, updatedAt: row.updatedAt })));
  }

  /** Upsert by (kind, key); a missing key creates a new record. */
  async save(tenantId: string, kind: string, key: string | undefined, data: unknown, user: AuthUser): Promise<unknown> {
    if (JSON.stringify(data ?? null).length > 60_000) throw new BadRequestException("Запись слишком большая");
    // A campaign link's key is its public address (/api/links/<key>). A time-ordered key would let anybody walk the
    // links of every company by counting, so links get a random one. Other kinds keep the sortable key.
    const recordKey = key || (kind === LINK_KIND ? `l${randomBytes(9).toString("base64url")}` : newSeqId("rk"));
    const saved = await prisma.$transaction(async (tx) => {
      const existing = await tx.appRecord.findUnique({ where: { tenantId_kind_key: { tenantId, kind, key: recordKey } } });
      // The redirector finds a link by its key alone, across companies. A second company saving the same key would
      // make the address ambiguous and switch the first company's link off, so a key has one owner.
      if (!existing && kind === LINK_KIND && (await tx.appRecord.count({ where: { kind, key: recordKey, tenantId: { not: tenantId } } })) > 0) {
        throw new ConflictException("Такой адрес ссылки уже занят: сохраните ссылку без своего ключа");
      }
      const json = data as Prisma.InputJsonValue;
      const row = existing
        ? await tx.appRecord.update({ where: { id: existing.id }, data: { data: json } })
        : await tx.appRecord.create({ data: { id: newSeqId("ar"), tenantId, kind, key: recordKey, data: json, createdBy: user.name } });
      await writeAudit(tx, tenantId, user.name, existing ? "update_record" : "add_record", kind, recordKey, null);
      return toPlain({ id: row.id, key: row.key, data: row.data, createdBy: row.createdBy, createdAt: row.createdAt, updatedAt: row.updatedAt });
    });
    // The role matrix is cached in the process, so a saved change of rights must drop that cache:
    // otherwise the new rights would only take effect after the cache TTL.
    if (kind === "permissions") invalidateMatrix(tenantId);
    return saved;
  }
}
