import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { toPlain } from "../common/plain";
import type { CreateCounterpartyDto } from "./create-counterparty.dto";

@Injectable()
export class CounterpartiesService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.counterparty.findMany({ where: { tenantId }, orderBy: [{ name: "asc" }, { id: "asc" }] });
    return toPlain(rows);
  }

  async create(tenantId: string, body: CreateCounterpartyDto): Promise<unknown> {
    const row = await prisma.counterparty.create({ data: { id: newId("cp"), tenantId, ...body } });
    return toPlain(row);
  }
}
