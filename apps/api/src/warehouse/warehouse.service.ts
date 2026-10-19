import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { mul2, round3, round4, sum2 } from "@wedom/shared";
import { todayIso } from "../common/clock";
import { newId, newSeqId } from "../common/ids";
import { writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedProject } from "../common/tenant-scope";
import type { CreateRequisitionDto } from "./requisition.dto";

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
      let seq = (await tx.requisition.count({ where: { tenantId } })) + 20;
      let number = `ЗС-${String(seq).padStart(3, "0")}`;
      while (await tx.requisition.findFirst({ where: { tenantId, number }, select: { id: true } })) {
        seq += 1;
        number = `ЗС-${String(seq).padStart(3, "0")}`;
      }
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

      await tx.requisition.update({ where: { id }, data: { status: "issued", issuedBy: actor } });

      if (req.type !== "purchase") {
        // A destination that names another ЖК of this tenant is a warehouse move; any other label is consumption at the work front.
        const destination = req.type === "transfer"
          ? await tx.project.findFirst({ where: { tenantId, name: { equals: req.toLabel.trim(), mode: "insensitive" } } })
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
}
