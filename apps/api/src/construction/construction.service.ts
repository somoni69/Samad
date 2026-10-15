import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { round2 } from "@wedom/shared";
import { writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { requireTenantId } from "../common/tenant";

@Injectable()
export class ConstructionService {
  async list(): Promise<unknown> {
    const rows = await prisma.constructionTask.findMany({ orderBy: [{ blockId: "asc" }, { plannedStart: "asc" }, { id: "asc" }] });
    return toPlain(rows);
  }

  /** demoStore.updateConstruction: clamp 0..100, block readiness = average of its stages, currentStage = this stage. */
  async setProgress(id: string, progressPct: number, actor: string): Promise<unknown> {
    const tenantId = await requireTenantId();
    return prisma.$transaction(async (tx) => {
      const row = await tx.constructionTask.findUnique({ where: { id } });
      if (!row) throw new NotFoundException("Construction stage not found");
      const pct = Math.max(0, Math.min(100, progressPct));
      await tx.constructionTask.update({ where: { id }, data: { progressPct: pct } });
      const rows = await tx.constructionTask.findMany({ where: { blockId: row.blockId } });
      const sum = rows.reduce((acc, item) => acc + Number(item.progressPct), 0);
      await tx.block.update({ where: { id: row.blockId }, data: { readinessPct: round2(sum / rows.length), currentStage: row.stageName } });
      await writeAudit(tx, tenantId, actor, "update_construction", "construction", id, String(pct));
      return toPlain(await tx.constructionTask.findUniqueOrThrow({ where: { id } }));
    });
  }
}
