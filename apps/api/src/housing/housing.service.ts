import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { equivalents, formatMoney, mul2, round2, sub2, sum2 } from "@wedom/shared";
import { todayIso } from "../common/clock";
import { newId, newSeqId } from "../common/ids";
import { nextCashNumber, rateOnDate, stamp, writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedAccount, ownedCharge, ownedHousingRequest, ownedUnit, tenantUnitIds, type Db } from "../common/tenant-scope";
import type {
  AccrueHousingDto,
  CreateHousingRequestDto,
  PayHousingDto,
  UpdateHousingChargeDto,
  UpdateHousingRequestDto,
} from "./housing.dto";

/** Owner of a unit is the client of its latest live contract; demo seed also kept clients under `cl-<unitId>`. */
async function ownerOfUnit(tx: Db, tenantId: string, unitId: string) {
  return tx.contract.findFirst({
    where: { tenantId, unitId, status: { not: "terminated" } },
    orderBy: { signedDate: "desc" },
    select: { client: { select: { fullName: true } } },
  });
}

/** Money for utilities lands in a TJS account chosen by the cashier, a cash desk by default. */
async function housingAccount(tx: Db, tenantId: string, requested?: string) {
  if (requested) {
    const account = await ownedAccount(tx, tenantId, requested);
    if (account.currency !== "TJS") throw new BadRequestException(`Счёт «${account.name}» не в TJS`);
    return account;
  }
  const cash = await tx.account.findFirst({ where: { tenantId, currency: "TJS", type: "cash" }, orderBy: { id: "asc" } });
  const account = cash ?? (await tx.account.findFirst({ where: { tenantId, currency: "TJS" }, orderBy: { id: "asc" } }));
  if (!account) throw new BadRequestException("Нет счёта в TJS для зачисления квартплаты");
  return account;
}

async function housingCategoryId(tx: Db, tenantId: string): Promise<string | null> {
  for (const name of ["Квартплата", "Поступления от клиентов", "Прочие поступления"]) {
    const row = await tx.cashCategory.findFirst({ where: { tenantId, kind: "income", name }, select: { id: true } });
    if (row) return row.id;
  }
  return null;
}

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
      if (units.length === 0) throw new BadRequestException("Нет сданных помещений: начислять не за что");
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
      if (result.count === 0) throw new BadRequestException("За этот период уже начислено");
      await writeAudit(tx, tenantId, actor, "accrue_housing", "housing", body.period, `${result.count} charges at ${body.tariff}`);
      return { ok: true, created: result.count, skipped: units.length - result.count };
    });
  }

  /** demoStore.payHousing: the charge grows and the same amount is posted as cash income. */
  async pay(tenantId: string, id: string, body: PayHousingDto, actor: string): Promise<unknown> {
    if (!(body.amount > 0)) throw new BadRequestException("Сумма должна быть больше нуля");
    const result = await prisma.$transaction(async (tx) => {
      const row = await ownedCharge(tx, tenantId, id);
      const debt = round2(sub2(Number(row.charged), Number(row.paid)));
      if (body.amount > debt + 0.001) throw new BadRequestException(`Сумма больше долга: осталось ${formatMoney(debt, "TJS")}`);
      const account = await housingAccount(tx, tenantId, body.accountId);
      const unit = await tx.unit.findFirst({ where: { id: row.unitId }, select: { projectId: true } });
      const rate = await rateOnDate(tx, tenantId, todayIso());
      const eq = equivalents(body.amount, "TJS", rate);
      const categoryId = await housingCategoryId(tx, tenantId);

      // The debt limit travels with the write: incrementing only while the charge still has room keeps two
      // parallel payments from both fitting into the same remainder.
      const grown = await tx.housingCharge.updateMany({
        where: { id, paid: { lte: round2(sub2(Number(row.charged), body.amount)) } },
        data: { paid: { increment: body.amount } },
      });
      if (grown.count === 0) throw new BadRequestException(`Сумма больше долга: осталось ${formatMoney(debt, "TJS")}`);
      await tx.account.update({ where: { id: account.id }, data: { balance: { increment: body.amount } } });
      const after = await tx.account.findUniqueOrThrow({ where: { id: account.id }, select: { balance: true } });
      await tx.cashTransaction.create({
        data: {
          id: newId("cash-house"),
          tenantId,
          number: await nextCashNumber(tx, tenantId),
          txDate: todayIso(),
          type: "income",
          accountId: account.id,
          counterAccountId: null,
          projectId: unit?.projectId ?? null,
          categoryId,
          contractId: null,
          counterpartyId: null,
          currency: "TJS",
          amount: body.amount,
          exchangeRate: rate,
          amountUsd: eq.usd,
          amountTjs: eq.tjs,
          balanceAfter: after.balance,
          purpose: `Квартплата за ${row.period}`,
          status: "posted",
          // The cash leg points back at its charge so liquidation can reverse the paid amount.
          paymentId: `housing:${id}`,
        },
      });
      await writeAudit(tx, tenantId, actor, "pay_housing", "housing", id, String(body.amount));
      return tx.housingCharge.findUniqueOrThrow({ where: { id } });
    });
    return toPlain(result);
  }

  /** A charge that already received money is corrected through the cash order, not by rewriting its history. */
  async updateCharge(tenantId: string, id: string, body: UpdateHousingChargeDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const row = await ownedCharge(tx, tenantId, id);
      if (Number(row.paid) > 0) {
        throw new ConflictException("По начислению есть оплата: сначала ликвидируйте кассовый ордер");
      }
      if (body.tariff === undefined) return row;
      const updated = await tx.housingCharge.update({
        where: { id },
        data: {
          tariffPerSqm: body.tariff,
          charged: mul2(Number(row.areaSqm), body.tariff),
        },
      });
      await writeAudit(tx, tenantId, actor, "update_housing_charge", "housing", id, String(body.tariff));
      return updated;
    });
    return toPlain(result);
  }

  async removeCharge(tenantId: string, id: string, actor: string): Promise<unknown> {
    await prisma.$transaction(async (tx) => {
      const row = await ownedCharge(tx, tenantId, id);
      if (Number(row.paid) > 0) {
        throw new ConflictException("По начислению есть оплата: сначала ликвидируйте кассовый ордер");
      }
      await tx.housingCharge.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_housing_charge", "housing", id, row.period);
    });
    return { id };
  }

  async updateRequest(tenantId: string, id: string, body: UpdateHousingRequestDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const row = await ownedHousingRequest(tx, tenantId, id);
      if (body.unitId) await ownedUnit(tx, tenantId, body.unitId);
      const updated = await tx.housingRequest.update({
        where: { id },
        data: {
          ...(body.unitId !== undefined ? { unitId: body.unitId } : {}),
          ...(body.text !== undefined ? { text: body.text } : {}),
          ...(body.phone !== undefined ? { phone: body.phone } : {}),
        },
      });
      await writeAudit(tx, tenantId, actor, "update_housing_request", "housing", id, row.id);
      return updated;
    });
    return toPlain(result);
  }

  async removeRequest(tenantId: string, id: string, actor: string): Promise<unknown> {
    await prisma.$transaction(async (tx) => {
      const row = await ownedHousingRequest(tx, tenantId, id);
      await tx.housingRequest.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_housing_request", "housing", id, row.id);
    });
    return { id };
  }

  async addRequest(tenantId: string, body: CreateHousingRequestDto): Promise<unknown> {
    const unit = await ownedUnit(prisma, tenantId, body.unitId);
    const contract = await ownerOfUnit(prisma, tenantId, unit.id);
    const row = await prisma.housingRequest.create({
      data: {
        id: newSeqId("hr"),
        unitId: unit.id,
        at: stamp(),
        author: contract?.client.fullName ?? "Собственник",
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
