import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";

const ACTOR = "api";

@Injectable()
export class PaymentsService {
  list(): Promise<unknown> {
    return prisma.clientPayment.findMany({
      orderBy: [{ paidAt: "desc" }, { id: "asc" }],
      include: {
        contract: { select: { id: true, number: true, status: true, currency: true } },
      },
    });
  }

  async liquidate(id: string, reason: string): Promise<unknown> {
    const payment = await prisma.clientPayment.findUnique({ where: { id } });
    if (!payment) throw new NotFoundException("Payment not found");
    return prisma.clientPayment.update({
      where: { id },
      data: {
        status: "liquidated",
        liquidationReason: reason.trim(),
        liquidatedBy: ACTOR,
        liquidatedAt: new Date().toISOString(),
      },
    });
  }
}
