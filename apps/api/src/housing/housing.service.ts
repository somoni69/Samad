import { BadRequestException, Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { add2, mul2, round2, sub2, sum2 } from "@wedom/shared";
import { newSeqId } from "../common/ids";
import { stamp, writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedCharge, ownedHousingRequest, ownedUnit, tenantUnitIds } from "../common/tenant-scope";
import type { AccrueHousingDto, CreateHousingRequestDto, PayHousingDto } from "./housing.dto";

@Injectable()
export class HousingService {
  async list(tenantId: string): Promise<unknown> {
    // Charges and requests carry only a unitId string, so they are scoped through the tenant's units.
    const unitIds = await tenantUnitIds(prisma, tenantId);
    const [charges, requests] = await Promise.all([
      prisma.housingCharge.findMany({ where: { unitId: { in: unitIds } }, orderBy: [{ period: "desc" }, { unitId: "asc" }] }),
      prisma.housingRequest.findMany({ where: { unitId: { in: unitIds } }, orderBy: [{ at: "desc" }, { id: "desc" }] }),
    ]);

    const charged = sum2(charges.map((row) => Number(row.charged)));
    const paid = sum2(charges.map((row) => Number(row.paid)));
    return toPlain({
      charges,
      requests,
      totals: {
        charged,
        paid,
        debt: round2(sub2(charged, paid)),
        openRequests: requests.filter((row) => row.status === "open").length,
      },
    });
  }

  /** demoStore.accrueHousing: one charge per commissioned, non-parking unit and period; existing ones are skipped. */
  async accrue(tenantId: string, body: AccrueHousingDto, actor: string): Promise<unknown> {
    if (!/^\d{4}-\d{2}$/.test(body.period)) throw new BadRequestException("Укажите период в формате ГГГГ-ММ");
    if (!(body.tariff > 0)) throw new BadRequestException("Тариф должен быть больше нуля");
    return prisma.$transaction(async (tx) => {
      const units = await tx.unit.findMany({
        where: { block: { project: { tenantId }, constructionStatus: "commissioned" }, category: { not: "parking" } },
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
      if (result.count === 0) throw new BadRequestException("Нет сданных помещений: начислять не за что");
      await writeAudit(tx, tenantId, actor, "accrue_housing", "housing", body.period, `${result.count} charges at ${body.tariff}`);
      return { ok: true, created: result.count, skipped: units.length - result.count };
    });
  }

  /** demoStore.payHousing: paid grows up to the charged amount (no cash entry, as in the demo). */
  async pay(tenantId: string, id: string, body: PayHousingDto, actor: string): Promise<unknown> {
    if (!(body.amount > 0)) throw new BadRequestException("Сумма должна быть больше нуля");
    const result = await prisma.$transaction(async (tx) => {
      const row = await ownedCharge(tx, tenantId, id);
      const debt = round2(sub2(Number(row.charged), Number(row.paid)));
      if (body.amount > debt + 0.001) throw new BadRequestException(`Сумма больше долга: осталось ${debt.toFixed(2)} TJS`);
      await tx.housingCharge.update({ where: { id }, data: { paid: round2(add2(Number(row.paid), body.amount)) } });
      await writeAudit(tx, tenantId, actor, "pay_housing", "housing", id, String(body.amount));
      return tx.housingCharge.findUniqueOrThrow({ where: { id } });
    });
    return toPlain(result);
  }

  async addRequest(tenantId: string, body: CreateHousingRequestDto): Promise<unknown> {
    const unit = await ownedUnit(prisma, tenantId, body.unitId);
    const client = await prisma.client.findFirst({ where: { id: `cl-${unit.id}`, tenantId }, select: { fullName: true } });
    const row = await prisma.housingRequest.create({
      data: {
        id: newSeqId("hr"),
        unitId: unit.id,
        at: stamp(),
        author: client?.fullName ?? "Собственник",
        phone: body.phone,
        text: body.text,
        status: "open",
      },
    });
    return toPlain(row);
  }

  async closeRequest(tenantId: string, id: string): Promise<unknown> {
    await ownedHousingRequest(prisma, tenantId, id);
    await prisma.housingRequest.update({ where: { id }, data: { status: "done" } });
    return toPlain(await prisma.housingRequest.findUniqueOrThrow({ where: { id } }));
  }
}
