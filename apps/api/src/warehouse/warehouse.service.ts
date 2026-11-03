import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { mul2, round3, round4, sum2 } from "@wedom/shared";
import { todayIso } from "../common/clock";
import { newId, newSeqId, nextDocNumber } from "../common/ids";
import { lockNumberSeries, writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedProject } from "../common/tenant-scope";
import type { Db } from "../common/tenant-scope";
import type { CreateRequisitionDto } from "./requisition.dto";
import type { CreateStockDto, UpdateStockDto } from "./stock.dto";
import type { UpdateRequisitionDto } from "./update-requisition.dto";

/**
 * This Postgres cluster folds only ASCII, so `mode: "insensitive"` would read «жк образец» as a ЖК other than
 * «ЖК Образец» and silently turn a transfer into consumption. A tenant has a handful of projects, so the
 * comparison is folded in JavaScript instead.
 */
async function matchDestinationProject(db: Db, tenantId: string, label: string) {
  if (!label) return null;
  const projects = await db.project.findMany({ where: { tenantId }, select: { id: true, name: true } });
  const wanted = label.toLocaleLowerCase("ru");
  return projects.find((project) => project.name.trim().toLocaleLowerCase("ru") === wanted) ?? null;
}

@Injectable()
export class WarehouseService {
  async list(tenantId: string): Promise<unknown> {
    const [stocks, invoices, requisitions] = await Promise.all([
      prisma.warehouseStock.findMany({ where: { tenantId }, orderBy: [{ projectId: "asc" }, { material: "asc" }] }),
      prisma.supplierInvoice.findMany({
        where: { tenantId },
        orderBy: [{ date: "desc" }, { id: "desc" }],
        include: { lines: { orderBy: { id: "asc" } } },
      }),
      prisma.requisition.findMany({
        where: { tenantId },
        orderBy: [{ date: "desc" }, { id: "desc" }],
        include: { lines: { orderBy: { id: "asc" } } },
      }),
    ]);

    return toPlain({
      stocks,
      invoices,
      requisitions,
      totals: {
        stockValueUsd: sum2(stocks.map((row) => mul2(Number(row.quantity), Number(row.avgPriceUsd)))),
        stockValueTjs: sum2(stocks.map((row) => mul2(Number(row.quantity), Number(row.avgPriceTjs)))),
      },
    });
  }

  /** Port of demoStore.addRequisition: priced from the current stock average, status open. */
  async addRequisition(tenantId: string, body: CreateRequisitionDto, actor: string): Promise<unknown> {
    if (!(body.quantity > 0)) throw new BadRequestException("Количество должно быть больше нуля");
    const material = body.material.trim();
    const unit = body.unit.trim();
    if (!material || !unit) throw new BadRequestException("Укажите материал и единицу измерения");
    const result = await prisma.$transaction(async (tx) => {
      await ownedProject(tx, tenantId, body.fromProjectId);
      const stock = await tx.warehouseStock.findFirst({ where: { tenantId, projectId: body.fromProjectId, material } });
      if (body.type !== "purchase" && !stock) throw new BadRequestException("Такого материала нет на складе объекта");
      await lockNumberSeries(tx, `requisition:${tenantId}`);
      const existing = await tx.requisition.findMany({ where: { tenantId }, select: { number: true } });
      const number = nextDocNumber("ЗС-", existing.map((row) => row.number));
      return tx.requisition.create({
        data: {
          id: newSeqId("req"),
          tenantId,
          number,
          date: todayIso(),
          type: body.type,
          fromProjectId: body.fromProjectId,
          toLabel: body.toLabel,
          amountUsd: stock ? mul2(body.quantity, Number(stock.avgPriceUsd)) : 0,
          amountTjs: stock ? mul2(body.quantity, Number(stock.avgPriceTjs)) : 0,
          createdBy: actor,
          issuedBy: null,
          status: "open",
          lines: { create: [{ material, unit, quantity: body.quantity }] },
        },
        include: { lines: true },
      });
    });
    return toPlain(result);
  }

  /** demoStore.issueRequisition: a purchase never touches stock, a move refills the destination warehouse. */
  async issueRequisition(tenantId: string, id: string, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const req = await tx.requisition.findFirst({ where: { id, tenantId }, include: { lines: true } });
      if (!req) throw new NotFoundException("Заявка не найдена");
      if (req.status !== "open") throw new ConflictException("Заявка уже обработана");
      // Claim the request before reading stock: two sessions that both saw «open» would write the material off twice.
      // The claim is part of this transaction, so any refusal below rolls it back.
      const claimed = await tx.requisition.updateMany({
        where: { id, tenantId, status: "open" },
        data: { status: "issued", issuedBy: actor },
      });
      if (claimed.count === 0) throw new ConflictException("Заявка уже обработана");

      if (req.type !== "purchase") {
        for (const line of req.lines) {
          const stock = await tx.warehouseStock.findFirst({
            where: { tenantId, projectId: req.fromProjectId, material: line.material },
          });
          const available = stock ? Number(stock.quantity) : 0;
          const needed = Number(line.quantity);
          if (available < needed - 0.0005) {
            throw new BadRequestException(`Недостаточно «${line.material}» на складе: есть ${round3(available)}, нужно ${round3(needed)}`);
          }
        }
      }

      if (req.type !== "purchase") {
        // A destination that names another ЖК of this tenant is a warehouse move; any other label is consumption at the work front.
        const destination = req.type === "transfer"
          ? await matchDestinationProject(tx, tenantId, req.toLabel.trim())
          : null;
        for (const line of req.lines) {
          const stock = await tx.warehouseStock.findFirst({
            where: { tenantId, projectId: req.fromProjectId, material: line.material },
          });
          if (!stock) continue;
          const quantity = Number(line.quantity);
          await tx.warehouseStock.update({
            where: { id: stock.id },
            data: { quantity: round3(Number(stock.quantity) - quantity) },
          });
          if (!destination || destination.id === req.fromProjectId) continue;
          const target = await tx.warehouseStock.findFirst({
            where: { tenantId, projectId: destination.id, material: line.material },
          });
          if (target) {
            const nextQty = round3(Number(target.quantity) + quantity);
            await tx.warehouseStock.update({
              where: { id: target.id },
              data: {
                quantity: nextQty,
                avgPriceUsd: round4((Number(target.quantity) * Number(target.avgPriceUsd) + quantity * Number(stock.avgPriceUsd)) / nextQty),
                avgPriceTjs: round4((Number(target.quantity) * Number(target.avgPriceTjs) + quantity * Number(stock.avgPriceTjs)) / nextQty),
              },
            });
          } else {
            await tx.warehouseStock.create({
              data: {
                id: newId("st"),
                tenantId,
                projectId: destination.id,
                material: line.material,
                unit: line.unit,
                quantity,
                avgPriceUsd: stock.avgPriceUsd,
                avgPriceTjs: stock.avgPriceTjs,
              },
            });
          }
        }
      }

      await writeAudit(tx, tenantId, actor, "issue_requisition", "requisition", id, req.number);
      return tx.requisition.findUniqueOrThrow({ where: { id }, include: { lines: true } });
    });
    return toPlain(result);
  }

  /** demoStore.cancelRequisition: status only, nothing is deleted. */
  async cancelRequisition(tenantId: string, id: string, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const req = await tx.requisition.findFirst({ where: { id, tenantId } });
      if (!req) throw new NotFoundException("Заявка не найдена");
      if (req.status !== "open") throw new ConflictException("Заявка уже обработана");
      await tx.requisition.update({ where: { id }, data: { status: "cancelled" } });
      await writeAudit(tx, tenantId, actor, "cancel_requisition", "requisition", id, req.number);
      return tx.requisition.findUniqueOrThrow({ where: { id }, include: { lines: true } });
    });
    return toPlain(result);
  }

  /** demoStore.updateRequisition: an open request can be corrected before it is issued. */
  async updateRequisition(tenantId: string, id: string, body: UpdateRequisitionDto, actor: string): Promise<unknown> {
    if (!(body.quantity > 0)) throw new BadRequestException("Количество должно быть больше нуля");
    const material = body.material.trim();
    const unit = body.unit.trim();
    if (!material || !unit) throw new BadRequestException("Укажите материал и единицу измерения");
    const result = await prisma.$transaction(async (tx) => {
      const req = await tx.requisition.findFirst({ where: { id, tenantId } });
      if (!req) throw new NotFoundException("Заявка не найдена");
      if (req.status !== "open") throw new ConflictException("Заявка уже обработана");
      await ownedProject(tx, tenantId, body.fromProjectId);
      const stock = await tx.warehouseStock.findFirst({ where: { tenantId, projectId: body.fromProjectId, material } });
      if (body.type !== "purchase" && !stock) throw new BadRequestException("Такого материала нет на складе объекта");
      await tx.requisitionLine.deleteMany({ where: { requisitionId: id } });
      const row = await tx.requisition.update({
        where: { id },
        data: {
          type: body.type,
          fromProjectId: body.fromProjectId,
          toLabel: body.toLabel,
          amountUsd: stock ? mul2(body.quantity, Number(stock.avgPriceUsd)) : 0,
          amountTjs: stock ? mul2(body.quantity, Number(stock.avgPriceTjs)) : 0,
          lines: { create: [{ material, unit, quantity: body.quantity }] },
        },
        include: { lines: true },
      });
      await writeAudit(tx, tenantId, actor, "update_requisition", "requisition", id, row.number);
      return row;
    });
    return toPlain(result);
  }

  /** Only an open request can be removed; issued history stays as it is. */
  async removeRequisition(tenantId: string, id: string, actor: string): Promise<unknown> {
    await prisma.$transaction(async (tx) => {
      const req = await tx.requisition.findFirst({ where: { id, tenantId } });
      if (!req) throw new NotFoundException("Заявка не найдена");
      if (req.status !== "open") throw new ConflictException("Обработанную заявку нельзя удалить: история сохраняется");
      await tx.requisitionLine.deleteMany({ where: { requisitionId: id } });
      await tx.requisition.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_requisition", "requisition", id, req.number);
    });
    return { id };
  }

  /** demoStore.addStock: a manually entered warehouse position, guarded against duplicate material per project. */
  async addStock(tenantId: string, body: CreateStockDto, actor: string): Promise<unknown> {
    const material = body.material.trim();
    const unit = body.unit.trim();
    if (!material || !unit) throw new BadRequestException("Укажите материал и единицу измерения");
    const result = await prisma.$transaction(async (tx) => {
      const project = await ownedProject(tx, tenantId, body.projectId);
      const clash = await tx.warehouseStock.findFirst({
        where: { tenantId, projectId: project.id, material },
        select: { id: true },
      });
      if (clash) throw new ConflictException("Такой материал уже есть на складе объекта");
      const row = await tx.warehouseStock.create({
        data: {
          id: newId("st"),
          tenantId,
          projectId: project.id,
          material,
          unit,
          quantity: body.quantity,
          avgPriceUsd: body.avgPriceUsd,
          avgPriceTjs: body.avgPriceTjs,
        },
      });
      await writeAudit(tx, tenantId, actor, "add_stock", "stock", row.id, material);
      return row;
    });
    return toPlain(result);
  }

  async updateStock(tenantId: string, id: string, body: UpdateStockDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const stock = await tx.warehouseStock.findFirst({ where: { id, tenantId } });
      if (!stock) throw new NotFoundException("Позиция склада не найдена");
      const material = body.material ?? stock.material;
      const unit = body.unit ?? stock.unit;
      if (!material.trim() || !unit.trim()) throw new BadRequestException("Укажите материал и единицу измерения");
      const clash = await tx.warehouseStock.findFirst({
        where: { tenantId, projectId: stock.projectId, material, id: { not: id } },
        select: { id: true },
      });
      if (clash) throw new ConflictException("Такой материал уже есть на складе объекта");
      const row = await tx.warehouseStock.update({
        where: { id },
        data: {
          material,
          unit,
          ...(body.quantity !== undefined ? { quantity: body.quantity } : {}),
          ...(body.avgPriceUsd !== undefined ? { avgPriceUsd: body.avgPriceUsd } : {}),
          ...(body.avgPriceTjs !== undefined ? { avgPriceTjs: body.avgPriceTjs } : {}),
        },
      });
      await writeAudit(tx, tenantId, actor, "update_stock", "stock", id, material);
      return row;
    });
    return toPlain(result);
  }

  /** Removal is refused while an open request still expects this material; nothing is silently written off. */
  async removeStock(tenantId: string, id: string, actor: string): Promise<unknown> {
    await prisma.$transaction(async (tx) => {
      const stock = await tx.warehouseStock.findFirst({ where: { id, tenantId } });
      if (!stock) throw new NotFoundException("Позиция склада не найдена");
      const open = await tx.requisition.findFirst({
        where: { tenantId, fromProjectId: stock.projectId, status: "open", lines: { some: { material: stock.material } } },
        select: { number: true },
      });
      if (open) throw new ConflictException(`Есть открытая заявка ${open.number}: сначала отпустите или отмените её`);
      await tx.warehouseStock.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_stock", "stock", id, stock.material);
    });
    return { id };
  }
}
