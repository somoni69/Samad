import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { toPlain } from "../common/plain";
import { requireTenantId } from "../common/tenant";
import type { CreateCounterpartyDto } from "./create-counterparty.dto";

@Injectable()
export class CounterpartiesService {
  async list(): Promise<unknown> {
    const rows = await prisma.counterparty.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }] });
    return toPlain(rows);
  }

  async create(body: CreateCounterpartyDto): Promise<unknown> {
    const tenantId = await requireTenantId();
    const row = await prisma.counterparty.create({ data: { id: newId("cp"), tenantId, ...body } });
    return toPlain(row);
  }
}
