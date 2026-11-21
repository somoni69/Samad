import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma, type Prisma } from "@wedom/db";
import { add2, equivalents, formatMoney, mul2, round2, round3, round4, type Currency } from "@wedom/shared";
import { isFutureDate } from "../common/clock";
import { newId, newSeqId, nextDocNumber } from "../common/ids";
import { alreadyLiquidated, lockNumberSeries, nextCashNumber, rateOnDate, reverseCashOrder, writeAudit, writeNotification } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedCounterparty, ownedProject, type Db } from "../common/tenant-scope";
import type { CreateInvoiceDto, InvoiceLineDto } from "./create-invoice.dto";
import type { UpdateInvoiceDto } from "./update-invoice.dto";

/** Account for a purchase paid on the spot: the chosen one or the tenant's first cash desk in that currency. */
async function paidInvoiceAccount(tx: Db, tenantId: string, requested: string | undefined, currency: Currency) {
  if (requested) {
    const account = await tx.account.findFirst({ where: { id: requested, tenantId } });
    if (!account) throw new BadRequestException("Счёт оплаты не найден");
    if (account.currency !== currency) throw new BadRequestException(`Счёт «${account.name}» в ${account.currency}, накладная в ${currency}`);
    return account;
  }
  const cash = await tx.account.findFirst({ where: { tenantId, currency, type: "cash" }, orderBy: { id: "asc" } });
  const account = cash ?? (await tx.account.findFirst({ where: { tenantId, currency }, orderBy: { id: "asc" } }));
  if (!account) throw new BadRequestException(`Нет счёта в ${currency} для оплаты накладной`);
  return account;
}

/** Preference order covers live tenants ("Стройматериалы") and the demo chart of accounts ("Материалы"). */
async function purchaseCategoryId(tx: Db, tenantId: string): Promise<string | null> {
  for (const name of ["Стройматериалы", "Материалы", "Прочие расходы"]) {
    const row = await tx.cashCategory.findFirst({ where: { tenantId, kind: "expense", name }, select: { id: true } });
    if (row) return row.id;
  }
  return null;
}

@Injectable()
export class InvoicesService {
  /** demoStore.postInvoice: the arrival price is dated with the rate of that day and moves the weighted average. */
  async create(tenantId: string, body: CreateInvoiceDto): Promise<unknown> {
    const lines = sourceLines(body);
    if (isFutureDate(body.date)) throw new BadRequestException("Дата накладной не может быть в будущем");
    return prisma.$transaction(async (tx) => {
      await ownedProject(tx, tenantId, body.projectId);
      await ownedCounterparty(tx, tenantId, body.counterpartyId);
      const rate = await rateOnDate(tx, tenantId, body.date);
      const currency = body.currency;
      const amount = lines.reduce((sum, line) => add2(sum, mul2(line.quantity, line.price)), 0);
      const amounts = equivalents(amount, currency, rate);
      const paidAccount = body.settlement === "paid" ? await paidInvoiceAccount(tx, tenantId, body.accountId, currency) : null;
      if (paidAccount && Number(paidAccount.balance) < amount - 0.001) {
        throw new BadRequestException(`Недостаточно средств на счёте «${paidAccount.name}»: есть ${formatMoney(Number(paidAccount.balance), currency)}`);
      }
      const categoryId = paidAccount ? await purchaseCategoryId(tx, tenantId) : null;
      await lockNumberSeries(tx, `invoice:${tenantId}`);
      const existing = await tx.supplierInvoice.findMany({ where: { tenantId }, select: { number: true } });

      const invoice = await tx.supplierInvoice.create({
        data: {
          id: newSeqId("inv"),
          tenantId,
          number: nextDocNumber("ПН-", existing.map((row) => row.number)),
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

      if (paidAccount) {
        // Paying two invoices at once must not spend the same money twice, so the limit is part of the decrement.
        const spent = await tx.account.updateMany({
          where: { id: paidAccount.id, tenantId, balance: { gte: amount } },
          data: { balance: { decrement: amount } },
        });
        if (spent.count === 0) {
          throw new BadRequestException(`Недостаточно средств на счёте «${paidAccount.name}»: есть ${formatMoney(Number(paidAccount.balance), currency)}`);
        }
        const after = await tx.account.findUniqueOrThrow({ where: { id: paidAccount.id }, select: { balance: true } });
        await tx.cashTransaction.create({
          data: {
            id: `cash-inv-${invoice.id}`,
            tenantId,
            number: await nextCashNumber(tx, tenantId),
            txDate: body.date,
            type: "expense",
            accountId: paidAccount.id,
            counterAccountId: null,
            projectId: body.projectId,
            categoryId,
            contractId: null,
            counterpartyId: body.counterpartyId,
            currency,
            amount,
            exchangeRate: rate,
            amountUsd: amounts.usd,
            amountTjs: amounts.tjs,
            balanceAfter: after.balance,
            purpose: `Оплата накладной ${invoice.number} (${invoice.supplierDoc})`,
            status: "posted",
          },
        });
      }

      return toPlain(invoice);
    });
  }

  /** Only descriptive fields: amounts, stock and cash are fixed by posting and unwound by liquidation. */
  async updateMeta(tenantId: string, id: string, body: UpdateInvoiceDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.supplierInvoice.findFirst({ where: { id, tenantId } });
      if (!invoice) throw new NotFoundException("Накладная не найдена");
      if (invoice.status !== "posted") throw new ConflictException("Ликвидированную накладную нельзя изменить");
      const row = await tx.supplierInvoice.update({
        where: { id },
        data: {
          ...(body.supplierDoc !== undefined ? { supplierDoc: body.supplierDoc } : {}),
          ...(body.note !== undefined ? { note: body.note } : {}),
        },
        include: { lines: true },
      });
      await writeAudit(tx, tenantId, actor, "update_invoice", "invoice", id, row.supplierDoc);
      return row;
    });
    return toPlain(result);
  }

  /** demoStore.liquidateInvoice: quantity and average price are rolled back exactly, unless the material is gone. */
  async liquidate(tenantId: string, id: string, reason: string, actor: string): Promise<unknown> {
    const text = reason.trim();
    if (!text) throw new BadRequestException("Нужна причина ликвидации");
    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.supplierInvoice.findFirst({ where: { id, tenantId }, include: { lines: true } });
      if (!invoice) throw new NotFoundException("Накладная не найдена");
      if (invoice.status === "liquidated") alreadyLiquidated("Накладная");

      // Claim the status first: a pre-check that passes in two parallel sessions must not restore the stock twice.
      // Everything below runs in this transaction, so a later refusal rolls the claim back too.
      const claimed = await tx.supplierInvoice.updateMany({
        where: { id, tenantId, status: { not: "liquidated" } },
        data: { status: "liquidated", liquidationReason: text },
      });
      if (claimed.count === 0) alreadyLiquidated("Накладная");

      // Nothing is rolled back until every line of the invoice is still on the shelf.
      for (const line of invoice.lines) {
        const stock = await tx.warehouseStock.findFirst({
          where: { tenantId, projectId: invoice.projectId, material: line.material },
          select: { quantity: true },
        });
        if (stock && Number(stock.quantity) < Number(line.quantity) - 0.0005) {
          throw new ConflictException(`Материал «${line.material}» уже списан со склада: нельзя ликвидировать приход`);
        }
      }

      const cashOrder = await tx.cashTransaction.findFirst({ where: { id: `cash-inv-${id}`, tenantId } });
      if (cashOrder) await reverseCashOrder(tx, cashOrder, text, actor);

      for (const line of invoice.lines) {
        // Re-read per line: one invoice may contain the same material twice.
        const stock = await tx.warehouseStock.findFirst({
          where: { tenantId, projectId: invoice.projectId, material: line.material },
        });
        if (!stock) continue;
        const priceUsd = invoice.currency === "USD" ? Number(line.price) : round2(Number(line.price) / Number(invoice.exchangeRate));
        const priceTjs = invoice.currency === "TJS" ? Number(line.price) : mul2(Number(line.price), Number(invoice.exchangeRate));
        const quantity = Number(stock.quantity);
        const lineQty = Number(line.quantity);
        const restQty = round3(quantity - lineQty);
        if (restQty <= 0) {
          await tx.warehouseStock.update({ where: { id: stock.id }, data: { quantity: 0, avgPriceUsd: 0, avgPriceTjs: 0 } });
          continue;
        }
        // Exact inverse of the weighted average applied on posting; the average keeps 4 decimals so a
        // post/liquidate round trip returns to the same book value.
        await tx.warehouseStock.update({
          where: { id: stock.id },
          data: {
            quantity: restQty,
            avgPriceUsd: round4((quantity * Number(stock.avgPriceUsd) - lineQty * priceUsd) / restQty),
            avgPriceTjs: round4((quantity * Number(stock.avgPriceTjs) - lineQty * priceTjs) / restQty),
          },
        });
      }

      await writeAudit(tx, tenantId, actor, "liquidate_invoice", "invoice", id, text);
      await writeNotification(tx, tenantId, actor, "Ликвидирована накладная", text, "/app/invoices");
      return tx.supplierInvoice.findUniqueOrThrow({ where: { id }, include: { lines: true } });
    });
    return toPlain(result);
  }
}

function sourceLines(body: CreateInvoiceDto): InvoiceLineDto[] {
  const lines = body.lines && body.lines.length > 0
    ? body.lines
    : body.material?.trim() && body.unit?.trim() && body.quantity != null && body.price != null
      ? [{ material: body.material, unit: body.unit, quantity: body.quantity, price: body.price }]
      : [];
  if (lines.length === 0) throw new BadRequestException("Добавьте хотя бы одну позицию");
  for (const line of lines) {
    if (!line.material.trim() || !line.unit.trim()) throw new BadRequestException("Укажите материал и единицу измерения");
    if (!(line.quantity > 0)) throw new BadRequestException("Количество должно быть больше нуля");
    if (line.price < 0) throw new BadRequestException("Цена не может быть отрицательной");
  }
  return lines;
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
      avgPriceUsd: round4((quantity * Number(stock.avgPriceUsd) + line.quantity * priceUsd) / nextQty),
      avgPriceTjs: round4((quantity * Number(stock.avgPriceTjs) + line.quantity * priceTjs) / nextQty),
    },
  });
}
