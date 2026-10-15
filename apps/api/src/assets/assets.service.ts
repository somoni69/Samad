import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { requireTenantId } from "../common/tenant";
import type { CreateAssetDto } from "./create-asset.dto";

@Injectable()
export class AssetsService {
  async create(body: CreateAssetDto): Promise<unknown> {
    const tenantId = await requireTenantId();
    const projectId = body.projectId?.trim() ? body.projectId.trim() : null;
    return prisma.asset.create({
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
  }
}
