import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";

@Injectable()
export class ContractsService {
  list(): Promise<unknown> {
    return prisma.contract.findMany({
      orderBy: [{ signedDate: "desc" }, { number: "asc" }],
      include: {
        client: { select: { id: true, fullName: true, phone: true } },
      },
    });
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
    return contract;
  }
}
