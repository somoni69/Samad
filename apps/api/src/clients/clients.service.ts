import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { toPlain } from "../common/plain";

@Injectable()
export class ClientsService {
  async list(): Promise<unknown> {
    const rows = await prisma.client.findMany({ orderBy: { fullName: "asc" } });
    return toPlain(rows);
  }
}
