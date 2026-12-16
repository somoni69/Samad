import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { prisma, type Prisma } from "@wedom/db";
import { daysBetween, round2, shiftDays } from "@wedom/shared";
import { todayIso } from "../common/clock";
import { newId } from "../common/ids";
import { writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedBlock, ownedEmployee, ownedStage, type Db } from "../common/tenant-scope";
import type { CreateWorkDto, MoveWorkDto, UpdateWorkDto } from "./construction.dto";

/**
 * Nine works starting today, each following the previous one's end shifted by
 * its offset (a negative offset means the next crew starts before the upstream work finishes).
 */
const TYPICAL_STAGES: { name: string; days: number; offset?: number; cost: number }[] = [
  { name: "Проектирование", days: 30, cost: 70_000 },
  { name: "Котлован", days: 45, cost: 95_000 },
  { name: "Фундамент", days: 90, cost: 160_000 },
  { name: "Каркас", days: 150, cost: 380_000 },
  { name: "Кладка", days: 90, cost: 210_000 },
  { name: "Кровля", days: 60, offset: -30, cost: 120_000 },
  { name: "Фасад", days: 60, cost: 150_000 },
  { name: "Инженерные сети", days: 120, offset: 15, cost: 110_000 },
  { name: "Сдача", days: 50, cost: 30_000 },
];

/**
 * Readiness is the average progress of the block's works and the current stage is
 * the running work (fact start without fact end), else the first unfinished work, else the previous stage.
 * A caller that knows the stage (the progress command) passes it explicitly, preserving the old endpoint behavior.
 */
async function recalcBlock(tx: Db, blockId: string, currentStageOverride?: string): Promise<void> {
  const block = await tx.block.findUniqueOrThrow({ where: { id: blockId }, select: { currentStage: true, constructionStatus: true } });
  // A delivered block keeps its headline: punch-list works must not push it back to «Проектирование».
  if (block.constructionStatus === "commissioned") {
    await tx.block.update({ where: { id: blockId }, data: { readinessPct: 100, currentStage: "Сдан" } });
    return;
  }
  const rows = await tx.constructionTask.findMany({
    where: { blockId },
    orderBy: [{ plannedStart: "asc" }, { id: "asc" }],
    select: { stageName: true, progressPct: true, factStart: true, factEnd: true },
  });
  if (rows.length === 0) {
    await tx.block.update({ where: { id: blockId }, data: { readinessPct: 0, currentStage: "Не начато" } });
    return;
  }
  const sum = rows.reduce((acc, item) => acc + Number(item.progressPct), 0);
  // A work at 100% is finished even when nobody typed its end date: it is no longer the current stage.
  const open = (item: (typeof rows)[number]) => Number(item.progressPct) < 100 && !item.factEnd;
  const running = rows.find((item) => open(item) && (item.factStart || Number(item.progressPct) > 0));
  const pending = rows.find(open);
  await tx.block.update({
    where: { id: blockId },
    data: {
      readinessPct: round2(sum / rows.length),
      currentStage: currentStageOverride ?? running?.stageName ?? pending?.stageName ?? block.currentStage,
    },
  });
}

/** Validates a predecessor and rejects a work pointing at itself (the screen never creates such a row). */
async function checkAfterId(tx: Db, tenantId: string, afterId: string, selfId?: string): Promise<void> {
  if (selfId && afterId === selfId) throw new BadRequestException("Работа-предшественник не найдена");
  await ownedStage(tx, tenantId, afterId);
}

/** Employee behind responsibleId; an empty value falls back to the block foreman (or to "no one"). */
async function resolveResponsible(
  tx: Db,
  tenantId: string,
  requested: string | null | undefined,
  fallback: string,
): Promise<string> {
  const value = requested?.trim() ?? "";
  if (!value) return fallback || "";
  await ownedEmployee(tx, tenantId, value);
  return value;
}

function checkPlannedRange(plannedStart: string, plannedEnd: string): void {
  if (plannedEnd < plannedStart) throw new BadRequestException("Окончание раньше начала.");
}

@Injectable()
export class ConstructionService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.constructionTask.findMany({
      where: { block: { project: { tenantId } } },
      orderBy: [{ blockId: "asc" }, { plannedStart: "asc" }, { id: "asc" }],
    });
    return toPlain(rows);
  }

  /** Clamp 0..100, block readiness = average of its stages, currentStage = this stage. */
  async setProgress(tenantId: string, id: string, progressPct: number, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const row = await ownedStage(tx, tenantId, id);
      const pct = Math.max(0, Math.min(100, progressPct));
      await tx.constructionTask.update({ where: { id }, data: { progressPct: pct } });
      await recalcBlock(tx, row.blockId, pct < 100 ? row.stageName : undefined);
      await writeAudit(tx, tenantId, actor, "update_construction", "construction", id, `${row.stageName}: готовность ${pct}%`);
      return toPlain(await tx.constructionTask.findUniqueOrThrow({ where: { id } }));
    });
  }

  /** New work starts at 0% with no facts; the block's headline numbers are refreshed. */
  async add(tenantId: string, body: CreateWorkDto, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const block = await ownedBlock(tx, tenantId, body.blockId);
      checkPlannedRange(body.plannedStart, body.plannedEnd);
      if (body.afterId) await checkAfterId(tx, tenantId, body.afterId);
      const responsibleId = await resolveResponsible(tx, tenantId, body.responsibleId, block.foremanId);
      const id = newId("gantt");
      const row = await tx.constructionTask.create({
        data: {
          id,
          blockId: block.id,
          stageName: body.stageName,
          plannedStart: body.plannedStart,
          plannedEnd: body.plannedEnd,
          progressPct: 0,
          delayDays: 0,
          responsibleId,
          factStart: null,
          factEnd: null,
          afterId: body.afterId ?? null,
          offsetDays: body.offsetDays ?? 0,
          note: body.note ?? null,
          costTjs: body.costTjs ?? null,
        },
      });
      await recalcBlock(tx, block.id);
      await writeAudit(tx, tenantId, actor, "add_work", "construction", id, row.stageName);
      return toPlain(row);
    });
  }

  /** Partial edit, progress clamped, delay grows when fact end slips past the plan. */
  async update(tenantId: string, id: string, body: UpdateWorkDto, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const existing = await ownedStage(tx, tenantId, id);
      const data: Prisma.ConstructionTaskUpdateInput = {};

      let plannedStart = existing.plannedStart;
      let plannedEnd = existing.plannedEnd;
      if (body.stageName !== undefined) data.stageName = body.stageName;
      if (body.plannedStart !== undefined) {
        plannedStart = body.plannedStart;
        data.plannedStart = plannedStart;
      }
      if (body.plannedEnd !== undefined) {
        plannedEnd = body.plannedEnd;
        data.plannedEnd = plannedEnd;
      }
      checkPlannedRange(plannedStart, plannedEnd);
      if (body.factStart !== undefined) data.factStart = body.factStart;
      if (body.factEnd !== undefined) data.factEnd = body.factEnd;
      if (body.progressPct !== undefined) data.progressPct = Math.max(0, Math.min(100, body.progressPct));
      if (body.note !== undefined) data.note = body.note;
      if (body.costTjs !== undefined) data.costTjs = body.costTjs;
      if (body.offsetDays !== undefined) data.offsetDays = Math.max(-365, Math.min(365, Math.trunc(body.offsetDays)));
      if (body.responsibleId !== undefined) {
        data.responsibleId = await resolveResponsible(tx, tenantId, body.responsibleId, "");
      }
      if (body.afterId !== undefined) {
        if (body.afterId === null) {
          data.afterId = null;
        } else {
          await checkAfterId(tx, tenantId, body.afterId, id);
          data.afterId = body.afterId;
        }
      }

      const factEnd = body.factEnd !== undefined ? body.factEnd : existing.factEnd;
      if (factEnd && plannedEnd < factEnd) {
        data.delayDays = Math.max(0, daysBetween(plannedEnd, factEnd));
      }

      const row = await tx.constructionTask.update({ where: { id }, data });
      await recalcBlock(tx, existing.blockId);
      await writeAudit(tx, tenantId, actor, "update_work", "construction", id, row.stageName);
      return toPlain(row);
    });
  }

  /** Orphaned successors are detached, then the block is recalculated. */
  async remove(tenantId: string, id: string, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const row = await ownedStage(tx, tenantId, id);
      await tx.constructionTask.updateMany({ where: { afterId: id }, data: { afterId: null } });
      await tx.constructionTask.delete({ where: { id } });
      await recalcBlock(tx, row.blockId);
      await writeAudit(tx, tenantId, actor, "delete_work", "construction", id, row.stageName);
      return { ok: true };
    });
  }

  /** Both planned dates shift; delayDays never shrinks and compares against the fact dates. */
  async move(tenantId: string, id: string, deltaDays: number, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const existing = await ownedStage(tx, tenantId, id);
      if (deltaDays === 0) {
        await recalcBlock(tx, existing.blockId);
        await writeAudit(tx, tenantId, actor, "move_work", "construction", id, `${existing.stageName}: без сдвига`);
        return toPlain(existing);
      }
      const shift = Math.round(deltaDays);
      const plannedStart = shiftDays(existing.plannedStart, shift);
      const plannedEnd = shiftDays(existing.plannedEnd, shift);
      const seeded = existing.delayDays;
      const delayDays = existing.factEnd
        ? Math.max(seeded, 0, daysBetween(plannedEnd, existing.factEnd))
        : existing.factStart
          ? Math.max(seeded, 0, daysBetween(plannedEnd, todayIso()))
          : Math.max(seeded, 0);
      const row = await tx.constructionTask.update({ where: { id }, data: { plannedStart, plannedEnd, delayDays } });
      await recalcBlock(tx, existing.blockId);
      await writeAudit(tx, tenantId, actor, "move_work", "construction", id, `${existing.stageName}: сдвиг на ${shift > 0 ? "+" : ""}${shift} дн.`);
      return toPlain(row);
    });
  }

  /** The nine standard stages, only for a block that has no works yet. */
  async addTypical(tenantId: string, blockId: string, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const block = await ownedBlock(tx, tenantId, blockId);
      const existing = await tx.constructionTask.count({ where: { blockId } });
      if (existing > 0) throw new ConflictException("У блока уже есть работы");

      let previousId: string | null = null;
      let previousEnd = todayIso();
      const data = TYPICAL_STAGES.map((step) => {
        const plannedStart = shiftDays(previousEnd, step.offset ?? 0);
        const plannedEnd = shiftDays(plannedStart, step.days);
        const id = newId("gantt");
        const row = {
          id,
          blockId,
          stageName: step.name,
          plannedStart,
          plannedEnd,
          progressPct: 0,
          delayDays: 0,
          responsibleId: block.foremanId || "",
          factStart: null,
          factEnd: null,
          afterId: previousId,
          offsetDays: step.offset ?? 0,
          note: null,
          costTjs: step.cost,
        };
        previousId = id;
        previousEnd = plannedEnd;
        return row;
      });
      await tx.constructionTask.createMany({ data });
      await recalcBlock(tx, blockId);
      await writeAudit(tx, tenantId, actor, "add_typical_schedule", "block", blockId, `${data.length} работ`);
      const rows = await tx.constructionTask.findMany({
        where: { blockId },
        orderBy: [{ plannedStart: "asc" }, { id: "asc" }],
      });
      return toPlain(rows);
    });
  }
}
