import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import {
  add2,
  formatQty,
  materialKey,
  mul2,
  quantityByMaterial,
  round3,
  round4,
  sameUnit,
  stockChangeNote,
  sum2,
  transferDestination,
  transferProblem,
  unitMismatch,
} from "@wedom/shared";
import { todayIso } from "../common/clock";
import { newId, newSeqId, nextDocNumber } from "../common/ids";
import { lockNumberSeries, writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { findStock, lockStock } from "../common/stock";
import { ownedProject } from "../common/tenant-scope";
import type { Db } from "../common/tenant-scope";
import type { CreateRequisitionDto } from "./requisition.dto";
import type { CreateStockDto, UpdateStockDto } from "./stock.dto";
import type { UpdateRequisitionDto } from "./update-requisition.dto";

/** Projects of the tenant for matching «Куда»: a tenant has a handful, and names are compared in JavaScript. */
const tenantProjects = (db: Db, tenantId: string) => db.project.findMany({ where: { tenantId }, select: { id: true, name: true } });

/**
 * Takes the request's row lock before its status is read, so issue, cancel, correction and removal of one request run
 * one after another and each sees what the previous one left. Reading first and locking later let an issue write off
 * the lines it had read before a correction replaced them.
 */
async function lockedRequest(db: Db, tenantId: string, id: string) {
  await db.$queryRaw`SELECT id FROM "Requisition" WHERE id = ${id} AND "tenantId" = ${tenantId} FOR UPDATE`;
  const req = await db.requisition.findFirst({ where: { id, tenantId }, include: { lines: { orderBy: { id: "asc" } } } });
  if (!req) throw new NotFoundException("Заявка не найдена");
  return req;
}

/**
 * What a request must say before anyone acts on it: a write-off or a move names a material that is on that ЖК's
 * warehouse, in the unit the warehouse keeps it in; a move goes to another ЖК of the company. The material, the unit
 * and the destination come back spelled as the warehouse spells them, so the issue finds them later.
 */
async function checkRequest(db: Db, tenantId: string, body: CreateRequisitionDto) {
  if (!(body.quantity > 0)) throw new BadRequestException("Количество должно быть больше нуля");
  const material = body.material.trim();
  const unit = body.unit.trim();
  let toLabel = body.toLabel.trim();
  if (!material || !unit) throw new BadRequestException("Укажите материал и единицу измерения");
  await ownedProject(db, tenantId, body.fromProjectId);
  if (body.type === "transfer") {
    const projects = await tenantProjects(db, tenantId);
    const problem = transferProblem(projects, body.fromProjectId, toLabel);
    if (problem) throw new BadRequestException(problem);
    toLabel = transferDestination(projects, toLabel)?.name ?? toLabel;
  } else if (!toLabel) {
    throw new BadRequestException("Укажите, куда идёт материал");
  }
  const stock = await findStock(db, tenantId, body.fromProjectId, material);
  if (body.type === "purchase") return { stock, material: stock?.material ?? material, unit, toLabel };
  if (!stock) throw new BadRequestException("Такого материала нет на складе объекта");
  const mismatch = unitMismatch(stock.material, stock.unit, unit);
  if (mismatch) throw new BadRequestException(mismatch);
  return { stock, material: stock.material, unit: stock.unit, toLabel };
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
    const result = await prisma.$transaction(async (tx) => {
      const checked = await checkRequest(tx, tenantId, body);
      await lockNumberSeries(tx, `requisition:${tenantId}`);
      const existing = await tx.requisition.findMany({ where: { tenantId }, select: { number: true } });
      const number = nextDocNumber("ЗС-", existing.map((row) => row.number));
      const row = await tx.requisition.create({
        data: {
          id: newSeqId("req"),
          tenantId,
          number,
          date: todayIso(),
          type: body.type,
          fromProjectId: body.fromProjectId,
          toLabel: checked.toLabel,
          amountUsd: checked.stock ? mul2(body.quantity, Number(checked.stock.avgPriceUsd)) : 0,
          amountTjs: checked.stock ? mul2(body.quantity, Number(checked.stock.avgPriceTjs)) : 0,
          createdBy: actor,
          issuedBy: null,
          status: "open",
          lines: { create: [{ material: checked.material, unit: checked.unit, quantity: body.quantity }] },
        },
        include: { lines: true },
      });
      await writeAudit(tx, tenantId, actor, "create_requisition", "requisition", row.id, `${number}: ${checked.material}, ${formatQty(body.quantity)} ${checked.unit}`);
      return row;
    });
    return toPlain(result);
  }

  /**
   * demoStore.issueRequisition: a purchase never touches stock, a write-off takes the material off the ЖК's warehouse,
   * a move also brings it to the other ЖК at the same average price. The request is valued at the average of the
   * moment the material leaves, and it is issued whole or not at all.
   */
  async issueRequisition(tenantId: string, id: string, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const req = await lockedRequest(tx, tenantId, id);
      if (req.status !== "open") throw new ConflictException("Заявка уже обработана");

      if (req.type !== "purchase") {
        let destination: { id: string; name: string } | null = null;
        if (req.type === "transfer") {
          const projects = await tenantProjects(tx, tenantId);
          const problem = transferProblem(projects, req.fromProjectId, req.toLabel);
          if (problem) throw new BadRequestException(`${problem}: заявку ${req.number} нужно изменить`);
          destination = transferDestination(projects, req.toLabel);
        }
        const lines = req.lines.map((line) => ({ material: line.material, unit: line.unit, quantity: Number(line.quantity) }));
        await lockStock(tx, tenantId, lines.flatMap((line) => [
          { projectId: req.fromProjectId, material: line.material },
          ...(destination ? [{ projectId: destination.id, material: line.material }] : []),
        ]));

        // Everything is checked before anything moves.
        for (const need of quantityByMaterial(lines).values()) {
          const stock = await findStock(tx, tenantId, req.fromProjectId, need.material);
          const available = stock ? Number(stock.quantity) : 0;
          if (!stock || available < need.quantity - 0.0005) {
            const unit = stock?.unit ?? lines.find((line) => materialKey(line.material) === materialKey(need.material))?.unit ?? "";
            throw new BadRequestException(`Недостаточно «${need.material}» на складе: есть ${formatQty(available)} ${unit}, нужно ${formatQty(need.quantity)} ${unit}`.replace(/\s+$/, ""));
          }
        }

        let amountUsd = 0;
        let amountTjs = 0;
        for (const line of lines) {
          // Re-read per line: one request may name the same material twice.
          const stock = await findStock(tx, tenantId, req.fromProjectId, line.material);
          if (!stock) continue;
          const mismatch = unitMismatch(stock.material, stock.unit, line.unit);
          if (mismatch) throw new BadRequestException(mismatch);
          const quantity = line.quantity;
          await tx.warehouseStock.update({ where: { id: stock.id }, data: { quantity: round3(Number(stock.quantity) - quantity) } });
          amountUsd = add2(amountUsd, mul2(quantity, Number(stock.avgPriceUsd)));
          amountTjs = add2(amountTjs, mul2(quantity, Number(stock.avgPriceTjs)));
          if (!destination) continue;

          const target = await findStock(tx, tenantId, destination.id, line.material);
          if (!target) {
            await tx.warehouseStock.create({
              data: {
                id: newId("st"),
                tenantId,
                projectId: destination.id,
                material: stock.material,
                unit: stock.unit,
                quantity,
                avgPriceUsd: stock.avgPriceUsd,
                avgPriceTjs: stock.avgPriceTjs,
              },
            });
            continue;
          }
          if (!sameUnit(target.unit, stock.unit)) {
            throw new BadRequestException(`«${target.material}» на складе ${destination.name} в «${target.unit}», а перемещается в «${stock.unit}»: единицы должны совпадать`);
          }
          const nextQty = round3(Number(target.quantity) + quantity);
          await tx.warehouseStock.update({
            where: { id: target.id },
            data: {
              quantity: nextQty,
              avgPriceUsd: round4((Number(target.quantity) * Number(target.avgPriceUsd) + quantity * Number(stock.avgPriceUsd)) / nextQty),
              avgPriceTjs: round4((Number(target.quantity) * Number(target.avgPriceTjs) + quantity * Number(stock.avgPriceTjs)) / nextQty),
            },
          });
        }
        await tx.requisition.update({ where: { id }, data: { amountUsd, amountTjs } });
      }

      await tx.requisition.update({ where: { id }, data: { status: "issued", issuedBy: actor } });
      await writeAudit(tx, tenantId, actor, "issue_requisition", "requisition", id, req.number);
      return tx.requisition.findUniqueOrThrow({ where: { id }, include: { lines: { orderBy: { id: "asc" } } } });
    });
    return toPlain(result);
  }

  /** demoStore.cancelRequisition: status only, nothing is deleted. */
  async cancelRequisition(tenantId: string, id: string, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const req = await lockedRequest(tx, tenantId, id);
      if (req.status !== "open") throw new ConflictException("Заявка уже обработана");
      await tx.requisition.update({ where: { id }, data: { status: "cancelled" } });
      await writeAudit(tx, tenantId, actor, "cancel_requisition", "requisition", id, req.number);
      return tx.requisition.findUniqueOrThrow({ where: { id }, include: { lines: { orderBy: { id: "asc" } } } });
    });
    return toPlain(result);
  }

  /** demoStore.updateRequisition: an open request can be corrected before it is issued. */
  async updateRequisition(tenantId: string, id: string, body: UpdateRequisitionDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const req = await lockedRequest(tx, tenantId, id);
      if (req.status !== "open") throw new ConflictException("Заявка уже обработана");
      const checked = await checkRequest(tx, tenantId, body);
      await tx.requisitionLine.deleteMany({ where: { requisitionId: id } });
      const row = await tx.requisition.update({
        where: { id },
        data: {
          type: body.type,
          fromProjectId: body.fromProjectId,
          toLabel: checked.toLabel,
          amountUsd: checked.stock ? mul2(body.quantity, Number(checked.stock.avgPriceUsd)) : 0,
          amountTjs: checked.stock ? mul2(body.quantity, Number(checked.stock.avgPriceTjs)) : 0,
          lines: { create: [{ material: checked.material, unit: checked.unit, quantity: body.quantity }] },
        },
        include: { lines: true },
      });
      await writeAudit(tx, tenantId, actor, "update_requisition", "requisition", id, `${row.number}: ${checked.material}, ${formatQty(body.quantity)} ${checked.unit}`);
      return row;
    });
    return toPlain(result);
  }

  /** Only an open request can be removed; issued history stays as it is. */
  async removeRequisition(tenantId: string, id: string, actor: string): Promise<unknown> {
    await prisma.$transaction(async (tx) => {
      const req = await lockedRequest(tx, tenantId, id);
      if (req.status !== "open") throw new ConflictException("Обработанную заявку нельзя удалить: история сохраняется");
      await tx.requisitionLine.deleteMany({ where: { requisitionId: id } });
      await tx.requisition.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_requisition", "requisition", id, req.number);
    });
    return { id };
  }

  /** demoStore.addStock: a manually entered warehouse position, guarded against a second row of one material. */
  async addStock(tenantId: string, body: CreateStockDto, actor: string): Promise<unknown> {
    const material = body.material.trim();
    const unit = body.unit.trim();
    if (!material || !unit) throw new BadRequestException("Укажите материал и единицу измерения");
    const result = await prisma.$transaction(async (tx) => {
      const project = await ownedProject(tx, tenantId, body.projectId);
      await lockStock(tx, tenantId, [{ projectId: project.id, material }]);
      const clash = await findStock(tx, tenantId, project.id, material);
      if (clash) throw new ConflictException(`«${clash.material}» уже есть на складе объекта`);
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
      await writeAudit(tx, tenantId, actor, "add_stock", "stock", row.id, `${material}: ${formatQty(body.quantity)} ${unit}`);
      return row;
    });
    return toPlain(result);
  }

  /**
   * A manual correction of a position. The journal keeps what changed (the quantity before and after), because a
   * corrected balance is exactly what an owner wants to see. A new name is refused while documents still name the
   * old one: an open request could not be issued, and a posted invoice could not be liquidated any more.
   */
  async updateStock(tenantId: string, id: string, body: UpdateStockDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const found = await tx.warehouseStock.findFirst({ where: { id, tenantId } });
      if (!found) throw new NotFoundException("Позиция склада не найдена");
      await lockStock(tx, tenantId, [
        { projectId: found.projectId, material: found.material },
        ...(body.material ? [{ projectId: found.projectId, material: body.material }] : []),
      ]);
      const stock = await tx.warehouseStock.findFirst({ where: { id, tenantId } });
      if (!stock) throw new NotFoundException("Позиция склада не найдена");
      const material = (body.material ?? stock.material).trim();
      const unit = (body.unit ?? stock.unit).trim();
      if (!material || !unit) throw new BadRequestException("Укажите материал и единицу измерения");

      if (material !== stock.material) {
        const others = await tx.warehouseStock.findMany({ where: { tenantId, projectId: stock.projectId, id: { not: id } }, select: { material: true } });
        if (others.some((row) => materialKey(row.material) === materialKey(material))) throw new ConflictException("Такой материал уже есть на складе объекта");
      }
      if (materialKey(material) !== materialKey(stock.material)) {
        const key = materialKey(stock.material);
        const requests = await tx.requisition.findMany({
          where: { tenantId, fromProjectId: stock.projectId, status: "open" },
          select: { number: true, lines: { select: { material: true } } },
        });
        const request = requests.find((row) => row.lines.some((line) => materialKey(line.material) === key));
        if (request) throw new ConflictException(`Название не изменить: на «${stock.material}» открыта заявка ${request.number}`);
        const invoices = await tx.supplierInvoice.findMany({
          where: { tenantId, projectId: stock.projectId, status: "posted" },
          select: { number: true, lines: { select: { material: true } } },
          orderBy: { date: "desc" },
        });
        const invoice = invoices.find((row) => row.lines.some((line) => materialKey(line.material) === key));
        if (invoice) throw new ConflictException(`Название не изменить: «${stock.material}» пришёл накладной ${invoice.number}, и связь с ней потеряется`);
      }

      const before = { material: stock.material, unit: stock.unit, quantity: Number(stock.quantity), avgPriceUsd: Number(stock.avgPriceUsd), avgPriceTjs: Number(stock.avgPriceTjs) };
      const note = stockChangeNote(before, {
        material,
        unit,
        quantity: body.quantity ?? before.quantity,
        avgPriceUsd: body.avgPriceUsd ?? before.avgPriceUsd,
        avgPriceTjs: body.avgPriceTjs ?? before.avgPriceTjs,
      });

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
      await writeAudit(tx, tenantId, actor, "update_stock", "stock", id, note);
      return row;
    });
    return toPlain(result);
  }

  /** Removal is refused while an open request still expects this material; the journal keeps what was on the shelf. */
  async removeStock(tenantId: string, id: string, actor: string): Promise<unknown> {
    await prisma.$transaction(async (tx) => {
      const found = await tx.warehouseStock.findFirst({ where: { id, tenantId } });
      if (!found) throw new NotFoundException("Позиция склада не найдена");
      await lockStock(tx, tenantId, [{ projectId: found.projectId, material: found.material }]);
      const stock = await tx.warehouseStock.findFirst({ where: { id, tenantId } });
      if (!stock) throw new NotFoundException("Позиция склада не найдена");
      const key = materialKey(stock.material);
      const requests = await tx.requisition.findMany({
        where: { tenantId, fromProjectId: stock.projectId, status: "open" },
        select: { number: true, lines: { select: { material: true } } },
      });
      const open = requests.find((row) => row.lines.some((line) => materialKey(line.material) === key));
      if (open) throw new ConflictException(`Есть открытая заявка ${open.number}: сначала отпустите или отмените её`);
      await tx.warehouseStock.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_stock", "stock", id, `${stock.material}: остаток ${formatQty(Number(stock.quantity))} ${stock.unit}`);
    });
    return { id };
  }
}
