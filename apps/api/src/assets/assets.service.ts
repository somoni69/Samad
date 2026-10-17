import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { toPlain } from "../common/plain";
import { ownedEmployee, ownedProject } from "../common/tenant-scope";
import type { CreateAssetDto } from "./create-asset.dto";

@Injectable()
export class AssetsService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.asset.findMany({ where: { tenantId }, orderBy: [{ inventoryNo: "asc" }, { id: "asc" }] });
    return toPlain(rows);
  }

  async create(tenantId: string, body: CreateAssetDto): Promise<unknown> {
    const projectId = body.projectId?.trim() ? body.projectId.trim() : null;
    // Both references must belong to this tenant: the object and the person responsible for the asset.
    if (projectId) await ownedProject(prisma, tenantId, projectId);
    await ownedEmployee(prisma, tenantId, body.molId.trim());
    const created = await prisma.asset.create({
      data: {
        id: newId("as"),
        tenantId,
        name: body.name.trim(),
        inventoryNo: body.inventoryNo.trim(),
        molId: body.molId.trim(),
        location: body.location.trim(),
        projectId,
        bookValueTjs: body.bookValueTjs,
        depreciationTjs: body.depreciationTjs,
      },
    });
    return toPlain(created);
  }
}
