import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { mul2, round2, TODAY } from "@wedom/shared";
import { newSeqId } from "../common/ids";
import { stamp, writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { requireTenantId } from "../common/tenant";
import type { AccrueHousingDto, CreateHousingRequestDto, PayHousingDto } from "./housing.dto";

@Injectable()
export class HousingService {
  async list(): Promise<unknown> {
    const [charges, requests] = await Promise.all([
      prisma.housingCharge.findMany({ orderBy: [{ period: "desc" }, { unitId: "asc" }] }),
      prisma.housingRequest.findMany({ orderBy: [{ at: "desc" }, { id: "desc" }] }),
    ]);

    let charged = 0;
    let paid = 0;
    for (const row of charges) {
      charged += Number(row.charged);
      paid += Number(row.paid);
    }

    return toPlain({
      charges,
      requests,
      totals: {
        charged: round2(charged),
        paid: round2(paid),
        debt: round2(charged - paid),
        openRequests: requests.filter((row) => row.status === "open").length,
      },
    });
  }

  /** demoStore.accrueHousing: one charge per commissioned, non-parking unit and period; existing ones are skipped. */
  async accrue(body: AccrueHousingDto, actor: string): Promise<unknown> {
    const tenantId = await requireTenantId();
    return prisma.$transaction(async (tx) => {
      const units = await tx.unit.findMany({
        where: { block: { constructionStatus: "commissioned" }, category: { not: "parking" } },
        select: { id: true, areaSqm: true },
      });
      const result = await tx.housingCharge.createMany({
        data: units.map((unit) => ({
          id: `h-${unit.id}-${body.period}`,
          unitId: unit.id,
          period: body.period,
          areaSqm: unit.areaSqm,
          tariffPerSqm: body.tariff,
          charged: mul2(Number(unit.areaSqm), body.tariff),
          paid: 0,
        })),
        skipDuplicates: true,
      });
      await writeAudit(tx, tenantId, actor, "accrue_housing", "housing", body.period, `${result.count} charges at ${body.tariff}`);
      return { ok: true, created: result.count, skipped: units.length - result.count };
    });
  }

  /** demoStore.payHousing: paid grows up to the charged amount (no cash entry, as in the demo). */
  async pay(id: string, body: PayHousingDto, actor: string): Promise<unknown> {
    const tenantId = await requireTenantId();
    const result = await prisma.$transaction(async (tx) => {
      const row = await tx.housingCharge.findUnique({ where: { id } });
      if (!row) throw new NotFoundException("Charge not found");
      const paid = round2(Math.min(Number(row.charged), Number(row.paid) + body.amount));
      await tx.housingCharge.update({ where: { id }, data: { paid } });
      await writeAudit(tx, tenantId, actor, "pay_housing", "housing", id, String(body.amount));
      return tx.housingCharge.findUniqueOrThrow({ where: { id } });
    });
    return toPlain(result);
  }

  async addRequest(body: CreateHousingRequestDto): Promise<unknown> {
    const unit = await prisma.unit.findUnique({ where: { id: body.unitId }, select: { id: true } });
    if (!unit) throw new NotFoundException("Unit not found");
    const client = await prisma.client.findUnique({ where: { id: `cl-${body.unitId}` }, select: { fullName: true } });
    const row = await prisma.housingRequest.create({
      data: {
        id: newSeqId("hr"),
        unitId: body.unitId,
        at: stamp(),
        author: client?.fullName ?? "Собственник",
        phone: body.phone,
        text: body.text,
        status: "open",
      },
    });
    return toPlain(row);
  }

  async closeRequest(id: string): Promise<unknown> {
    const found = await prisma.housingRequest.updateMany({ where: { id }, data: { status: "done" } });
    if (found.count === 0) throw new NotFoundException("Request not found");
    return toPlain(await prisma.housingRequest.findUniqueOrThrow({ where: { id } }));
  }
}
