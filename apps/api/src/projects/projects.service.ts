import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { round2 } from "@wedom/shared";
import { newId } from "../common/ids";
import { removeFacade, saveDataUrl } from "../files/facade-storage";
import { stamp, writeAudit, writeNotification } from "../common/ledger";
import { toPlain } from "../common/plain";
import { requireTenantId } from "../common/tenant";
import type { CreateBlockDto, CreateProjectDto } from "./structure.dto";

const MAX_FACADE = 1_500_000;

@Injectable()
export class ProjectsService {
  async list(): Promise<unknown> {
    const rows = await prisma.project.findMany({
      orderBy: { name: "asc" },
      include: { blocks: { orderBy: { name: "asc" } } },
    });
    return toPlain(rows);
  }

  async units(projectId: string): Promise<unknown> {
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException("Project not found");
    const rows = await prisma.unit.findMany({
      where: { projectId },
      orderBy: [{ entrance: "asc" }, { floor: "asc" }, { unitNumber: "asc" }],
    });
    return toPlain(rows);
  }

  /** demoStore.addProject: active project. */
  async addProject(body: CreateProjectDto, actor: string): Promise<unknown> {
    const tenantId = await requireTenantId();
    return prisma.$transaction(async (tx) => {
      const row = await tx.project.create({ data: { id: newId("prj"), tenantId, name: body.name, address: body.address, status: "active" } });
      await writeAudit(tx, tenantId, actor, "add_project", "project", row.id, row.name);
      return toPlain(row);
    });
  }

  /** demoStore.addBlock: building, planned 2027-12-31, foreman emp-for, readiness 0. */
  async addBlock(projectId: string, body: CreateBlockDto, actor: string): Promise<unknown> {
    const tenantId = await requireTenantId();
    return prisma.$transaction(async (tx) => {
      const project = await tx.project.findFirst({ where: { id: projectId, tenantId } });
      if (!project) throw new NotFoundException("Project not found");
      const row = await tx.block.create({
        data: {
          id: newId("blk"), projectId, name: body.name, floors: body.floors, entrances: body.entrances,
          constructionStatus: "building", plannedCompletion: "2027-12-31", commissionedAt: null, showProgressToBuyers: false,
          readinessPct: 0, delayDays: 0, currentStage: "Проектирование", foremanId: "emp-for", lastVerifiedAt: null,
          plannedBudgetTjs: 0, facadeImageUrl: null,
        },
      });
      await writeAudit(tx, tenantId, actor, "add_block", "block", row.id, row.name);
      return toPlain(row);
    });
  }

  private async block(tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], id: string) {
    const block = await tx.block.findUnique({ where: { id } });
    if (!block) throw new NotFoundException("Block not found");
    return block;
  }

  /** demoStore.verifyBlock: stamps lastVerifiedAt and posts a non-critical, non-rule notification. */
  async verify(id: string, actor: string): Promise<unknown> {
    const tenantId = await requireTenantId();
    return prisma.$transaction(async (tx) => {
      const block = await this.block(tx, id);
      const row = await tx.block.update({ where: { id }, data: { lastVerifiedAt: stamp().slice(0, 10) } });
      await writeNotification(tx, tenantId, actor, "График проверен", `${block.name}: без изменений`, "/app/schedule", { critical: false, rule: false });
      await writeAudit(tx, tenantId, actor, "verify_block", "block", id, block.name);
      return toPlain(row);
    });
  }

  async setShowProgress(id: string, value: boolean, actor: string): Promise<unknown> {
    const tenantId = await requireTenantId();
    return prisma.$transaction(async (tx) => {
      await this.block(tx, id);
      const row = await tx.block.update({ where: { id }, data: { showProgressToBuyers: value } });
      await writeAudit(tx, tenantId, actor, "set_show_progress", "block", id, String(value));
      return toPlain(row);
    });
  }

  async setPlannedBudget(id: string, amount: number, actor: string): Promise<unknown> {
    const tenantId = await requireTenantId();
    const value = round2(Math.max(0, amount));
    return prisma.$transaction(async (tx) => {
      await this.block(tx, id);
      const row = await tx.block.update({ where: { id }, data: { plannedBudgetTjs: value } });
      await writeAudit(tx, tenantId, actor, "set_planned_budget", "block", id, String(value));
      return toPlain(row);
    });
  }

  /** demoStore.setFacadeImage: data URL up to 1.5 MB (characters) or null to clear. */
  async setFacade(id: string, dataUrl: string | null, actor: string): Promise<unknown> {
    const tenantId = await requireTenantId();
    if (dataUrl && dataUrl.length > MAX_FACADE) throw new BadRequestException("Файл больше 1,5 МБ. Сожмите рендер.");
    const stored = dataUrl ? await saveDataUrl(dataUrl) : null;
    if (dataUrl && !stored) throw new BadRequestException("Facade must be a png, jpeg or webp image");
    return prisma.$transaction(async (tx) => {
      const before = await this.block(tx, id);
      const row = await tx.block.update({ where: { id }, data: { facadeImageUrl: stored } });
      await removeFacade(before.facadeImageUrl);
      await writeAudit(tx, tenantId, actor, "set_facade_image", "block", id, dataUrl ? "set" : "cleared");
      return toPlain({ id: row.id, facadeImageUrl: row.facadeImageUrl });
    });
  }
}
