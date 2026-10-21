import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { round2 } from "@wedom/shared";
import { todayIso } from "../common/clock";
import { newId } from "../common/ids";
import { isFacadeUrl, removeFacade, saveDataUrl } from "../files/facade-storage";
import { stamp, writeAudit, writeNotification } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedBlock, ownedEmployee, ownedProject } from "../common/tenant-scope";
import type { CreateBlockDto, CreateProjectDto, FacadeFitDto } from "./structure.dto";

const MAX_FACADE = 3_000_000;

@Injectable()
export class ProjectsService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.project.findMany({
      where: { tenantId },
      orderBy: { name: "asc" },
      include: { blocks: { orderBy: { name: "asc" } } },
    });
    return toPlain(rows);
  }

  async units(tenantId: string, projectId: string): Promise<unknown> {
    await ownedProject(prisma, tenantId, projectId);
    const rows = await prisma.unit.findMany({
      where: { projectId },
      orderBy: [{ entrance: "asc" }, { floor: "asc" }, { unitNumber: "asc" }],
    });
    return toPlain(rows);
  }

  /** demoStore.addProject: active project. */
  async addProject(tenantId: string, body: CreateProjectDto, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const row = await tx.project.create({ data: { id: newId("prj"), tenantId, name: body.name, address: body.address, status: "active" } });
      await writeAudit(tx, tenantId, actor, "add_project", "project", row.id, row.name);
      return toPlain(row);
    });
  }

  /** demoStore.addBlock: building, planned 2027-12-31, foreman is the tenant's first active employee. */
  async addBlock(tenantId: string, projectId: string, body: CreateBlockDto, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      await ownedProject(tx, tenantId, projectId);
      const foreman = await tx.employee.findFirst({
        where: { tenantId, status: "active" },
        orderBy: { id: "asc" },
        select: { id: true },
      });
      const row = await tx.block.create({
        data: {
          id: newId("blk"), projectId, name: body.name, floors: body.floors, entrances: body.entrances,
          constructionStatus: "building", plannedCompletion: "2027-12-31", commissionedAt: null, showProgressToBuyers: false,
          readinessPct: 0, delayDays: 0, currentStage: "Проектирование", foremanId: foreman?.id ?? "", lastVerifiedAt: null,
          plannedBudgetTjs: 0, facadeImageUrl: null,
        },
      });
      await writeAudit(tx, tenantId, actor, "add_block", "block", row.id, row.name);
      return toPlain(row);
    });
  }

  /** demoStore.verifyBlock: stamps lastVerifiedAt and posts a non-critical, non-rule notification. */
  async verify(tenantId: string, id: string, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const block = await ownedBlock(tx, tenantId, id);
      const row = await tx.block.update({ where: { id }, data: { lastVerifiedAt: stamp().slice(0, 10) } });
      await writeNotification(tx, tenantId, actor, "График проверен", `${block.name}: без изменений`, "/app/schedule", { critical: false, rule: false });
      await writeAudit(tx, tenantId, actor, "verify_block", "block", id, block.name);
      return toPlain(row);
    });
  }

  /** Delivered block: housing charges only accrue for commissioned blocks, so this is the switch into ЖКХ. */
  async commission(tenantId: string, id: string, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const block = await ownedBlock(tx, tenantId, id);
      if (block.constructionStatus === "commissioned") throw new ConflictException("Блок уже сдан");
      const row = await tx.block.update({
        where: { id },
        data: { constructionStatus: "commissioned", commissionedAt: todayIso(), currentStage: "Сдан", readinessPct: 100 },
      });
      await writeAudit(tx, tenantId, actor, "commission_block", "block", id, block.name);
      return toPlain(row);
    });
  }

  async setShowProgress(tenantId: string, id: string, value: boolean, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      await ownedBlock(tx, tenantId, id);
      const row = await tx.block.update({ where: { id }, data: { showProgressToBuyers: value } });
      await writeAudit(tx, tenantId, actor, "set_show_progress", "block", id, String(value));
      return toPlain(row);
    });
  }

  async setPlannedBudget(tenantId: string, id: string, amount: number, actor: string): Promise<unknown> {
    if (amount < 0) throw new BadRequestException("Бюджет не может быть отрицательным");
    const value = round2(amount);
    return prisma.$transaction(async (tx) => {
      await ownedBlock(tx, tenantId, id);
      const row = await tx.block.update({ where: { id }, data: { plannedBudgetTjs: value } });
      await writeAudit(tx, tenantId, actor, "set_planned_budget", "block", id, String(value));
      return toPlain(row);
    });
  }

  /** demoStore.setBlockForeman: only the block foreman changes; existing works keep their responsible. */
  async setForeman(tenantId: string, id: string, employeeId: string | null, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      await ownedBlock(tx, tenantId, id);
      if (employeeId) await ownedEmployee(tx, tenantId, employeeId);
      const row = await tx.block.update({ where: { id }, data: { foremanId: employeeId ?? "" } });
      await writeAudit(tx, tenantId, actor, "set_foreman", "block", id, employeeId ?? "cleared");
      return toPlain(row);
    });
  }

  /** Facades arrive as data URLs already resized by the browser; null clears the image. */
  async setFacade(tenantId: string, id: string, dataUrl: string | null, actor: string): Promise<unknown> {
    if (dataUrl && dataUrl.length > MAX_FACADE) throw new BadRequestException("Файл больше 3 МБ. Попробуйте другой рендер.");
    // Ownership is checked before anything is written to disk, so a foreign block id cannot create a file.
    const before = await ownedBlock(prisma, tenantId, id);
    const stored = dataUrl ? await saveDataUrl(dataUrl) : null;
    if (dataUrl && !stored) throw new BadRequestException("Нужно изображение png, jpeg или webp");
    return prisma.$transaction(async (tx) => {
      const row = await tx.block.update({ where: { id }, data: { facadeImageUrl: stored } });
      await removeFacade(before.facadeImageUrl);
      await writeAudit(tx, tenantId, actor, "set_facade_image", "block", id, dataUrl ? "set" : "cleared");
      return toPlain({ id: row.id, facadeImageUrl: row.facadeImageUrl });
    });
  }

  /** Stores the vertical calibration of the building inside the facade photo; the floor count comes from the block. */
  async setFacadeFit(tenantId: string, id: string, fit: FacadeFitDto, actor: string): Promise<unknown> {
    const top = Math.round(fit.top * 10_000) / 10_000;
    const bottom = Math.round(fit.bottom * 10_000) / 10_000;
    if (top + bottom > 0.8) throw new BadRequestException("Оставьте видимой хотя бы пятую часть кадра");
    return prisma.$transaction(async (tx) => {
      const before = await ownedBlock(tx, tenantId, id);
      if (!isFacadeUrl(before.facadeImageUrl)) throw new BadRequestException("Сначала загрузите рендер фасада");
      const base = before.facadeImageUrl.split("?")[0];
      const next = top < 0.0005 && bottom < 0.0005 ? base : `${base}?fit=${top.toFixed(4)},${bottom.toFixed(4)}`;
      const row = await tx.block.update({ where: { id }, data: { facadeImageUrl: next } });
      await writeAudit(tx, tenantId, actor, "set_facade_fit", "block", id, `${top},${bottom}`);
      return toPlain({ id: row.id, facadeImageUrl: row.facadeImageUrl });
    });
  }
}
