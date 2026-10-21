import { ConflictException, Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { toPlain } from "../common/plain";
import type { ImportUnitsDto, ImportUnitRowDto } from "./import-units.dto";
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
