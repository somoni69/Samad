import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { toPlain } from "../common/plain";

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

@Injectable()
export class WarehouseService {
  async list(): Promise<unknown> {
    const [stocks, invoices, requisitions] = await Promise.all([
      prisma.warehouseStock.findMany({ orderBy: [{ projectId: "asc" }, { material: "asc" }] }),
      prisma.supplierInvoice.findMany({
        orderBy: { date: "desc" },
        include: { lines: { orderBy: { id: "asc" } } },
      }),
      prisma.requisition.findMany({
        orderBy: { date: "desc" },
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
}
