import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { toPlain } from "../common/plain";

@Injectable()
export class CounterpartiesService {
  async list(): Promise<unknown> {
    const rows = await prisma.counterparty.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }] });
    return toPlain(rows);
  }
}
