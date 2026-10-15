import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { toPlain } from "../common/plain";

@Injectable()
export class ContractsService {
  async list(): Promise<unknown> {
    const rows = await prisma.contract.findMany({
      orderBy: [{ signedDate: "desc" }, { number: "asc" }],
      include: {
        client: { select: { id: true, fullName: true, phone: true } },
      },
    });
    return toPlain(rows);
  }

  async get(id: string): Promise<unknown> {
    const contract = await prisma.contract.findUnique({
      where: { id },
      include: {
        client: true,
        schedule: { orderBy: { installmentNumber: "asc" } },
        payments: { orderBy: { paidAt: "asc" } },
      },
    });
    if (!contract) throw new NotFoundException("Contract not found");
    return toPlain(contract);
  }
}
