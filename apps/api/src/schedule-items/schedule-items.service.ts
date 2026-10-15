import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { toPlain } from "../common/plain";

@Injectable()
export class ScheduleItemsService {
  async list(): Promise<unknown> {
    const rows = await prisma.paymentScheduleItem.findMany({ orderBy: [{ contractId: "asc" }, { installmentNumber: "asc" }] });
    return toPlain(rows);
  }
}
