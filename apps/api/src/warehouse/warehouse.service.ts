import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { mul2, round3, TODAY } from "@wedom/shared";
import { newSeqId } from "../common/ids";
import { writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { requireTenantId } from "../common/tenant";
import type { CreateRequisitionDto } from "./requisition.dto";

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

@Injectable()
export class WarehouseService {
  async list(): Promise<unknown> {
    const [stocks, invoices, requisitions] = await Promise.all([
      prisma.warehouseStock.findMany({ orderBy: [{ projectId: "asc" }, { material: "asc" }] }),
      prisma.supplierInvoice.findMany({
        orderBy: [{ date: "desc" }, { id: "desc" }],
        include: { lines: { orderBy: { id: "asc" } } },
      }),
      prisma.requisition.findMany({
        orderBy: [{ date: "desc" }, { id: "desc" }],
        include: { lines: { orderBy: { id: "asc" } } },
      }),
    ]);

    let valueUsd = 0;
    let valueTjs = 0;
    for (const row of stocks) {
      valueUsd += Number(row.quantity) * Number(row.avgPriceUsd);
      valueTjs += Number(row.quantity) * Number(row.avgPriceTjs);
    }

    return toPlain({
      stocks,
      invoices,
      requisitions,
      totals: {
        stockValueUsd: round2(valueUsd),
        stockValueTjs: round2(valueTjs),
      },
    });
  }

  /** Port of demoStore.addRequisition: priced from the current stock average, status open. */
  async addRequisition(body: CreateRequisitionDto, actor: string): Promise<unknown> {
    const tenantId = await requireTenantId();
    const result = await prisma.$transaction(async (tx) => {
      const project = await tx.project.findFirst({ where: { id: body.fromProjectId, tenantId }, select: { id: true } });
      if (!project) throw new NotFoundException("Project not found");
      const stock = await tx.warehouseStock.findFirst({ where: { tenantId, projectId: body.fromProjectId, material: body.material } });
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
          date: TODAY,
          type: body.type,
          fromProjectId: body.fromProjectId,
          toLabel: body.toLabel,
          amountUsd: stock ? mul2(body.quantity, Number(stock.avgPriceUsd)) : 0,
          amountTjs: stock ? mul2(body.quantity, Number(stock.avgPriceTjs)) : 0,
          createdBy: actor,
          issuedBy: null,
          status: "open",
          lines: { create: [{ material: body.material, unit: body.unit, quantity: body.quantity }] },
        },
        include: { lines: true },
      });
    });
    return toPlain(result);
  }

  /** demoStore.issueRequisition: open -> issued, stock goes down but never below zero. */
  async issueRequisition(id: string, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const req = await tx.requisition.findUnique({ where: { id }, include: { lines: true } });
      if (!req) throw new NotFoundException("Requisition not found");
      const claimed = await tx.requisition.updateMany({ where: { id, status: "open" }, data: { status: "issued", issuedBy: actor } });
      if (claimed.count === 0) throw new ConflictException("Requisition is not open");
      for (const line of req.lines) {
        const stock = await tx.warehouseStock.findFirst({
          where: { tenantId: req.tenantId, projectId: req.fromProjectId, material: line.material },
        });
        if (!stock) continue;
        const next = round3(Math.max(0, Number(stock.quantity) - Number(line.quantity)));
        await tx.warehouseStock.update({ where: { id: stock.id }, data: { quantity: next } });
      }
      await writeAudit(tx, req.tenantId, actor, "issue_requisition", "requisition", id, req.number);
      return tx.requisition.findUniqueOrThrow({ where: { id }, include: { lines: true } });
    });
    return toPlain(result);
  }

  /** demoStore.cancelRequisition: status only, nothing is deleted. */
  async cancelRequisition(id: string, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const req = await tx.requisition.findUnique({ where: { id } });
      if (!req) throw new NotFoundException("Requisition not found");
      const claimed = await tx.requisition.updateMany({ where: { id, status: "open" }, data: { status: "cancelled" } });
      if (claimed.count === 0) throw new ConflictException("Requisition is not open");
      await writeAudit(tx, req.tenantId, actor, "cancel_requisition", "requisition", id, req.number);
      return tx.requisition.findUniqueOrThrow({ where: { id }, include: { lines: true } });
    });
    return toPlain(result);
  }
}
