import { ConflictException, Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { toPlain } from "../common/plain";
import type { ImportUnitsDto, ImportUnitRowDto, UpdateUnitDto } from "./import-units.dto";
import { writeAudit } from "../common/ledger";
import { ownedBlock, ownedUnit } from "../common/tenant-scope";

@Injectable()
export class UnitsService {
  /** demoStore.bookUnit: only a free unit can be reserved. */
  async book(tenantId: string, id: string): Promise<unknown> {
    await ownedUnit(prisma, tenantId, id);
    const claimed = await prisma.unit.updateMany({ where: { id, status: "available" }, data: { status: "reserved" } });
    if (claimed.count === 0) throw new ConflictException("Помещение уже занято");
    return toPlain(await prisma.unit.findUniqueOrThrow({ where: { id } }));
  }

  /** demoStore.addUnit: one available unit in a block of this tenant. */
  async add(tenantId: string, body: ImportUnitRowDto & { blockId: string }, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const block = await ownedBlock(tx, tenantId, body.blockId);
      const unitNumber = body.unitNumber.trim();
      const clash = await tx.unit.findFirst({ where: { blockId: block.id, unitNumber }, select: { id: true } });
      if (clash) throw new ConflictException(`Помещение №${unitNumber} уже есть в этом блоке`);
      const row = await tx.unit.create({
        data: {
          id: newId(`unt-${block.id}`), blockId: block.id, projectId: block.projectId, entrance: body.entrance, floor: body.floor,
          unitNumber, category: body.category, rooms: body.rooms, areaSqm: body.areaSqm,
          pricePerSqm: body.pricePerSqm, currency: body.currency, status: "available",
        },
      });
      await writeAudit(tx, tenantId, actor, "add_unit", "unit", row.id, row.unitNumber);
      return toPlain(row);
    });
  }

  /** A contracted unit keeps its printed number, area and price: the contract total is derived from them. */
  async update(tenantId: string, id: string, body: UpdateUnitDto, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const unit = await ownedUnit(tx, tenantId, id);
      const unitNumber = body.unitNumber?.trim() ?? unit.unitNumber;
      const areaSqm = body.areaSqm ?? Number(unit.areaSqm);
      const pricePerSqm = body.pricePerSqm ?? Number(unit.pricePerSqm);
      const currency = body.currency ?? unit.currency;
      const printed = unitNumber !== unit.unitNumber || areaSqm !== Number(unit.areaSqm) || pricePerSqm !== Number(unit.pricePerSqm) || currency !== unit.currency;
      if (printed) {
        const contracts = await tx.contract.count({ where: { unitId: id } });
        if (contracts > 0) throw new ConflictException("По помещению есть договор: номер, площадь и цена правятся только через него");
      }
      if (unitNumber !== unit.unitNumber) {
        const clash = await tx.unit.findFirst({ where: { blockId: unit.blockId, unitNumber, id: { not: id } }, select: { id: true } });
        if (clash) throw new ConflictException(`Помещение №${unitNumber} уже есть в этом блоке`);
      }
      const row = await tx.unit.update({
        where: { id },
        data: {
          ...(body.entrance !== undefined ? { entrance: body.entrance } : {}),
          ...(body.floor !== undefined ? { floor: body.floor } : {}),
          unitNumber,
          ...(body.category !== undefined ? { category: body.category } : {}),
          ...(body.rooms !== undefined ? { rooms: body.rooms } : {}),
          areaSqm,
          pricePerSqm,
          currency,
        },
      });
      await writeAudit(tx, tenantId, actor, "update_unit", "unit", id, row.unitNumber);
      return toPlain(row);
    });
  }

  /** Nothing that carries money or a resident request may outlive the unit: those rows store only a unitId. */
  async remove(tenantId: string, id: string, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const unit = await ownedUnit(tx, tenantId, id);
      const blockers: [string, Promise<number>][] = [
        ["договор", tx.contract.count({ where: { unitId: id } })],
        ["платежи", tx.clientPayment.count({ where: { unitId: id } })],
        ["начисления ЖКХ", tx.housingCharge.count({ where: { unitId: id } })],
        ["заявки жильцов", tx.housingRequest.count({ where: { unitId: id } })],
      ];
      const counts = await Promise.all(blockers.map(([, count]) => count));
      const labels = blockers.map(([label], index) => (counts[index] > 0 ? label : null)).filter(Boolean);
      if (labels.length > 0) throw new ConflictException(`По помещению есть ${labels.join(", ")}: удаление невозможно`);
      await tx.unit.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_unit", "unit", id, unit.unitNumber);
      return { id };
    });
  }

  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.unit.findMany({
      where: { block: { project: { tenantId } } },
      orderBy: [{ blockId: "asc" }, { entrance: "asc" }, { floor: "asc" }, { unitNumber: "asc" }],
    });
    return toPlain(rows);
  }

  async importRows(tenantId: string, body: ImportUnitsDto): Promise<{ added: number; skipped: number }> {
    const block = await ownedBlock(prisma, tenantId, body.blockId);

    const existing = await prisma.unit.findMany({
      where: { blockId: block.id },
      select: { unitNumber: true },
    });
    const seen = new Set(existing.map((row) => row.unitNumber.trim()));
    const data: {
      id: string;
      blockId: string;
      projectId: string;
      entrance: number;
      floor: number;
      unitNumber: string;
      category: string;
      rooms: number;
      areaSqm: number;
      pricePerSqm: number;
      currency: string;
      status: string;
    }[] = [];
    let skipped = 0;

    for (const row of body.rows) {
      const unitNumber = row.unitNumber.trim();
      if (!unitNumber || row.areaSqm <= 0 || seen.has(unitNumber)) {
        skipped += 1;
        continue;
      }
      seen.add(unitNumber);
      data.push({
        id: newId(`unt-${block.id}`),
        blockId: block.id,
        projectId: block.projectId,
        entrance: row.entrance,
        floor: row.floor,
        unitNumber,
        category: row.category,
        rooms: row.rooms,
        areaSqm: row.areaSqm,
        pricePerSqm: row.pricePerSqm,
        currency: row.currency,
        status: "available",
      });
    }

    if (data.length > 0) await prisma.unit.createMany({ data });
    return { added: data.length, skipped };
  }
}
