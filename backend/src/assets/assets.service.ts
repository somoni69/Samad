import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedAsset, ownedEmployee, ownedProject } from "../common/tenant-scope";
import type { CreateAssetDto, UpdateAssetDto } from "./create-asset.dto";

@Injectable()
export class AssetsService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.asset.findMany({ where: { tenantId }, orderBy: [{ inventoryNo: "asc" }, { id: "asc" }] });
    return toPlain(rows);
  }

  async create(tenantId: string, body: CreateAssetDto, actor: string): Promise<unknown> {
    const projectId = body.projectId?.trim() ? body.projectId.trim() : null;
    if (body.bookValueTjs < 0 || body.depreciationTjs < 0) throw new BadRequestException("Стоимость и износ не могут быть отрицательными");
    if (body.depreciationTjs > body.bookValueTjs) throw new BadRequestException("Износ не может быть больше балансовой стоимости");
    // Both references must belong to this tenant: the object and the person responsible for the asset.
    if (projectId) await ownedProject(prisma, tenantId, projectId);
    await ownedEmployee(prisma, tenantId, body.molId.trim());
    const inventoryNo = body.inventoryNo.trim();
    const clash = await prisma.asset.findFirst({ where: { tenantId, inventoryNo }, select: { id: true } });
    if (clash) throw new ConflictException(`Инвентарный номер ${inventoryNo} уже занят`);
    return prisma.$transaction(async (tx) => {
      const created = await tx.asset.create({
        data: {
          id: newId("as"),
          tenantId,
          name: body.name.trim(),
          inventoryNo,
          molId: body.molId.trim(),
          location: body.location.trim(),
          projectId,
          bookValueTjs: body.bookValueTjs,
          depreciationTjs: body.depreciationTjs,
        },
      });
      await writeAudit(tx, tenantId, actor, "add_asset", "asset", created.id, inventoryNo);
      return toPlain(created);
    });
  }

  async update(tenantId: string, id: string, body: UpdateAssetDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const asset = await ownedAsset(tx, tenantId, id);
      const inventoryNo = body.inventoryNo ?? asset.inventoryNo;
      const molId = body.molId ?? asset.molId;
      const projectId = body.projectId === undefined ? asset.projectId : body.projectId;
      const bookValueTjs = body.bookValueTjs ?? Number(asset.bookValueTjs);
      const depreciationTjs = body.depreciationTjs ?? Number(asset.depreciationTjs);
      if (bookValueTjs < 0 || depreciationTjs < 0) throw new BadRequestException("Стоимость и износ не могут быть отрицательными");
      if (depreciationTjs > bookValueTjs) throw new BadRequestException("Износ не может быть больше балансовой стоимости");
      if (projectId) await ownedProject(tx, tenantId, projectId);
      await ownedEmployee(tx, tenantId, molId);
      if (inventoryNo !== asset.inventoryNo) {
        const clash = await tx.asset.findFirst({ where: { tenantId, inventoryNo, id: { not: id } }, select: { id: true } });
        if (clash) throw new ConflictException(`Инвентарный номер ${inventoryNo} уже занят`);
      }
      const updated = await tx.asset.update({
        where: { id },
        data: {
          name: body.name ?? asset.name,
          inventoryNo,
          molId,
          location: body.location ?? asset.location,
          projectId,
          bookValueTjs,
          depreciationTjs,
        },
      });
      await writeAudit(tx, tenantId, actor, "update_asset", "asset", id, inventoryNo);
      return updated;
    });
    return toPlain(result);
  }

  async remove(tenantId: string, id: string, actor: string): Promise<unknown> {
    await prisma.$transaction(async (tx) => {
      const asset = await ownedAsset(tx, tenantId, id);
      await tx.asset.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_asset", "asset", id, asset.inventoryNo);
    });
    return { id };
  }
}
