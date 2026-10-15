import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma, type Prisma } from "@wedom/db";
import { DEFAULT_USD_TO_TJS, add2, equivalents, mul2, round2, round3, type Currency } from "@wedom/shared";
import { newId } from "../common/ids";
import { conflict, writeAudit, writeNotification } from "../common/ledger";
import { toPlain } from "../common/plain";
import { requireTenantId } from "../common/tenant";
import type { CreateInvoiceDto, InvoiceLineDto } from "./create-invoice.dto";

@Injectable()
export class InvoicesService {
  async create(body: CreateInvoiceDto): Promise<unknown> {
    const lines = sourceLines(body);
    const tenantId = await requireTenantId();
    const project = await prisma.project.findFirst({
      where: { id: body.projectId, tenantId },
      select: { id: true },
    });
    if (!project) throw new NotFoundException("Project not found");
    const counterparty = await prisma.counterparty.findFirst({
      where: { id: body.counterpartyId, tenantId },
      select: { id: true },
    });
    if (!counterparty) throw new NotFoundException("Counterparty not found");

    return prisma.$transaction(async (tx) => {
      const rateRow = await tx.exchangeRate.findFirst({
        where: { tenantId },
        orderBy: { effectiveFrom: "desc" },
      });
      const quoted = rateRow ? Number(rateRow.buyUsdToTjs) : 0;
      const rate = quoted > 0 ? quoted : DEFAULT_USD_TO_TJS;
      const currency = body.currency;
      const amount = lines.reduce((sum, line) => add2(sum, mul2(line.quantity, line.price)), 0);
      const amounts = equivalents(amount, currency, rate);
      const count = await tx.supplierInvoice.count({ where: { tenantId } });
      const seq = count + 10;

      const invoice = await tx.supplierInvoice.create({
        data: {
          id: newId("inv"),
          tenantId,
          number: `ПН-${String(seq).padStart(3, "0")}`,
          date: body.date,
          projectId: body.projectId,
          supplierDoc: body.supplierDoc.trim(),
          counterpartyId: body.counterpartyId,
          settlement: body.settlement,
          currency,
          amount,
          exchangeRate: rate,
          amountUsd: amounts.usd,
          amountTjs: amounts.tjs,
          note: body.note?.trim() ?? "",
          status: "posted",
          lines: {
            create: lines.map((line) => ({
              material: line.material.trim(),
              unit: line.unit.trim(),
              quantity: line.quantity,
              price: line.price,
              currency,
            })),
          },
        },
        include: { lines: true },
      });

      for (const line of lines) {
        await applyStock(tx, tenantId, body.projectId, currency, rate, line);
      }

      return toPlain(invoice);
    });
  }

  async liquidate(id: string, reason: string, actor: string): Promise<unknown> {
    const text = reason.trim();
    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.supplierInvoice.findUnique({ where: { id }, include: { lines: true } });
      if (!invoice) throw new NotFoundException("Invoice not found");
      const claimed = await tx.supplierInvoice.updateMany({
        where: { id, status: { not: "liquidated" } },
        data: { status: "liquidated", liquidationReason: text },
      });
      if (claimed.count === 0) conflict("Invoice");

      for (const line of invoice.lines) {
        const stock = await tx.warehouseStock.findFirst({
          where: { tenantId: invoice.tenantId, projectId: invoice.projectId, material: line.material },
        });
        if (!stock) continue;
        const next = round3(Math.max(0, Number(stock.quantity) - Number(line.quantity)));
        await tx.warehouseStock.update({ where: { id: stock.id }, data: { quantity: next } });
      }

      await writeAudit(tx, invoice.tenantId, actor, "liquidate_invoice", "invoice", id, text);
      await writeNotification(tx, invoice.tenantId, actor, "Ликвидирована накладная", text, "/app/invoices");
      return tx.supplierInvoice.findUniqueOrThrow({ where: { id }, include: { lines: true } });
    });
    return toPlain(result);
  }
}

function sourceLines(body: CreateInvoiceDto): InvoiceLineDto[] {
  if (body.lines && body.lines.length > 0) return body.lines;
  if (body.material?.trim() && body.unit?.trim() && body.quantity != null && body.price != null) {
    return [{ material: body.material, unit: body.unit, quantity: body.quantity, price: body.price }];
  }
  throw new BadRequestException("At least one invoice line is required");
}

async function applyStock(
  tx: Prisma.TransactionClient,
  tenantId: string,
  projectId: string,
  currency: Currency,
  rate: number,
  line: InvoiceLineDto,
): Promise<void> {
  const material = line.material.trim();
  const priceUsd = currency === "USD" ? line.price : round2(line.price / rate);
  const priceTjs = currency === "TJS" ? line.price : mul2(line.price, rate);
  const stock = await tx.warehouseStock.findFirst({
    where: { tenantId, projectId, material },
  });
  if (!stock) {
    await tx.warehouseStock.create({
      data: {
        id: newId("st"),
        tenantId,
        projectId,
        material,
        unit: line.unit.trim(),
        quantity: line.quantity,
        avgPriceUsd: priceUsd,
        avgPriceTjs: priceTjs,
      },
    });
    return;
  }

  const quantity = Number(stock.quantity);
  const nextQty = round3(quantity + line.quantity);
  if (nextQty <= 0) return;
  await tx.warehouseStock.update({
    where: { id: stock.id },
    data: {
      quantity: nextQty,
      avgPriceUsd: round2((quantity * Number(stock.avgPriceUsd) + line.quantity * priceUsd) / nextQty),
      avgPriceTjs: round2((quantity * Number(stock.avgPriceTjs) + line.quantity * priceTjs) / nextQty),
    },
  });
}
