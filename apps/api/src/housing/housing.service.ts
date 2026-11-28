import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { prisma, type HousingCharge } from "@wedom/db";
import {
  countText,
  equivalents,
  formatMoney,
  housingOrderLink,
  housingPayProblem,
  housingPeriodProblem,
  housingTariffProblem,
  mul2,
  periodLabel,
  phoneDigits,
  round2,
  sub2,
  sum2,
} from "@wedom/shared";
import { todayIso, tomorrowIso } from "../common/clock";
import { newId, newSeqId } from "../common/ids";
import { lockNumberSeries, nextCashNumber, rateOnDate, stamp, writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedAccount, ownedCharge, ownedHousingRequest, ownedUnit, tenantUnitIds, type Db } from "../common/tenant-scope";
import type {
  AccrueHousingDto,
  CreateHousingRequestDto,
  PayHousingDto,
  UpdateHousingChargeDto,
  UpdateHousingRequestDto,
} from "./housing.dto";

const UNIT_FORMS = ["помещение", "помещения", "помещений"] as const;

/** Owner of a unit is the client of its latest live contract; demo seed also kept clients under `cl-<unitId>`. */
async function ownerOfUnit(tx: Db, tenantId: string, unitId: string) {
  return tx.contract.findFirst({
    where: { tenantId, unitId, status: { not: "terminated" } },
    orderBy: { signedDate: "desc" },
    select: { client: { select: { fullName: true } } },
  });
}

/** «ЖК Образец · Блок А, кв. 12»: how a unit is named in the journal and in the purpose of a cash order. */
async function unitCaption(db: Db, unitId: string): Promise<string> {
  const unit = await db.unit.findFirst({ where: { id: unitId }, select: { unitNumber: true, projectId: true, block: { select: { name: true } } } });
  if (!unit) return "Помещение";
  const project = await db.project.findFirst({ where: { id: unit.projectId }, select: { name: true } });
  const place = [project?.name, unit.block?.name].filter(Boolean).join(" · ");
  return `${place}${place ? ", " : ""}кв. ${unit.unitNumber}`;
}

/**
 * Locks the charge before reading it. A payment checks the debt it read: without the lock a tariff edit committed
 * between the read and the write let a payment of the old sum land on a smaller charge, and a removal could delete a
 * charge that had just been paid.
 */
async function lockedCharge(db: Db, tenantId: string, id: string): Promise<HousingCharge> {
  await db.$queryRaw`
    SELECT h.id FROM "HousingCharge" h JOIN "Unit" u ON u.id = h."unitId" JOIN "Project" p ON p.id = u."projectId"
    WHERE h.id = ${id} AND p."tenantId" = ${tenantId} FOR UPDATE OF h`;
  return ownedCharge(db, tenantId, id);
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

/** A resident is called back: the number must have 9 to 15 digits, as on the contact form. */
function phoneProblem(phone: string): string | null {
  const digits = phoneDigits(phone).length;
  return digits >= 9 && digits <= 15 ? null : "Телефон — от 9 до 15 цифр";
}

const quote = (text: string) => (text.length > 80 ? `${text.slice(0, 79)}…` : text);

@Injectable()
export class HousingService {
  /**
   * Charges and requests carry only a unitId string, so they are scoped through the tenant's units. Owners of billed
   * units come along: the housing role has no contracts, and its table read «—» in every «Собственник» cell.
   */
  async list(tenantId: string): Promise<unknown> {
    const unitIds = await tenantUnitIds(prisma, tenantId);
    const [charges, requests, billable] = await Promise.all([
      prisma.housingCharge.findMany({ where: { unitId: { in: unitIds } }, orderBy: [{ period: "desc" }, { unitId: "asc" }] }),
      prisma.housingRequest.findMany({ where: { unitId: { in: unitIds } }, orderBy: [{ at: "desc" }, { id: "desc" }] }),
      prisma.unit.findMany({ where: { block: { project: { tenantId }, constructionStatus: "commissioned" } }, select: { id: true } }),
    ]);
    const shown = [...new Set([...billable.map((unit) => unit.id), ...charges.map((row) => row.unitId), ...requests.map((row) => row.unitId)])];
    const contracts = shown.length
      ? await prisma.contract.findMany({
          where: { tenantId, unitId: { in: shown }, status: { not: "terminated" } },
          orderBy: { signedDate: "desc" },
          select: { unitId: true, client: { select: { fullName: true, phone: true } } },
        })
      : [];
    const owners = new Map<string, { unitId: string; name: string; phone: string }>();
    for (const contract of contracts) {
      if (!owners.has(contract.unitId)) owners.set(contract.unitId, { unitId: contract.unitId, name: contract.client.fullName, phone: contract.client.phone });
    }

    const charged = sum2(charges.map((row) => Number(row.charged)));
    const paid = sum2(charges.map((row) => Number(row.paid)));
    return toPlain({
      charges,
      requests,
      owners: [...owners.values()],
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
    // The server may run behind Dushanbe: tomorrow's date keeps the first hours of a new month open.
    const problem = housingPeriodProblem(body.period, tomorrowIso()) ?? housingTariffProblem(body.tariff);
    if (problem) throw new BadRequestException(problem);
    const label = periodLabel(body.period);
    return prisma.$transaction(async (tx) => {
      // Two accruals of one month at once: the second waits and counts what the first created.
      await lockNumberSeries(tx, `housing:${tenantId}:${body.period}`);
      const units = await tx.unit.findMany({
        where: { block: { project: { tenantId }, constructionStatus: "commissioned" }, category: { not: "parking" } },
        select: { id: true, areaSqm: true },
      });
      if (units.length === 0) throw new BadRequestException("Нет сданных помещений: начислять не за что");
      const existing = await tx.housingCharge.findMany({
        where: { period: body.period, unitId: { in: units.map((unit) => unit.id) } },
        select: { unitId: true },
      });
      const seen = new Set(existing.map((row) => row.unitId));
      const fresh = units.filter((unit) => !seen.has(unit.id));
      if (fresh.length === 0) throw new BadRequestException(`За ${label} квартплата уже начислена всем сданным помещениям`);
      const data = fresh.map((unit) => ({
        id: `h-${unit.id}-${body.period}`,
        unitId: unit.id,
        period: body.period,
        areaSqm: unit.areaSqm,
        tariffPerSqm: body.tariff,
        charged: mul2(Number(unit.areaSqm), body.tariff),
        paid: 0,
      }));
      const result = await tx.housingCharge.createMany({ data, skipDuplicates: true });
      const total = sum2(data.map((row) => row.charged));
      await writeAudit(
        tx,
        tenantId,
        actor,
        "accrue_housing",
        "housing",
        body.period,
        `${label}: ${countText(result.count, UNIT_FORMS)} по ${formatMoney(body.tariff)} с. за м², начислено ${formatMoney(total, "TJS")}`,
      );
      return { ok: true, created: result.count, skipped: units.length - result.count, total };
    });
  }

  /** demoStore.payHousing: the charge grows and the same amount is posted as cash income. */
  async pay(tenantId: string, id: string, body: PayHousingDto, actor: string): Promise<unknown> {
    if (!(body.amount > 0)) throw new BadRequestException("Сумма должна быть больше нуля");
    const result = await prisma.$transaction(async (tx) => {
      const row = await lockedCharge(tx, tenantId, id);
      const debt = round2(sub2(Number(row.charged), Number(row.paid)));
      const problem = housingPayProblem(body.amount, debt);
      if (problem) throw new BadRequestException(problem);
      const account = await housingAccount(tx, tenantId, body.accountId);
      const unit = await tx.unit.findFirst({ where: { id: row.unitId }, select: { projectId: true } });
      const caption = await unitCaption(tx, row.unitId);
      const rate = await rateOnDate(tx, tenantId, todayIso());
      const eq = equivalents(body.amount, "TJS", rate);
      const categoryId = await housingCategoryId(tx, tenantId);

      // The row is locked; the limit still travels with the write, so the charge can never be paid past its sum.
      const grown = await tx.housingCharge.updateMany({
        where: { id, paid: { lte: round2(sub2(Number(row.charged), body.amount)) } },
        data: { paid: { increment: body.amount } },
      });
      if (grown.count === 0) throw new BadRequestException(`Сумма больше долга: осталось ${formatMoney(debt, "TJS")}`);
      await tx.account.update({ where: { id: account.id }, data: { balance: { increment: body.amount } } });
      const after = await tx.account.findUniqueOrThrow({ where: { id: account.id }, select: { balance: true } });
      const number = await nextCashNumber(tx, tenantId);
      await tx.cashTransaction.create({
        data: {
          id: newId("cash-house"),
          tenantId,
          number,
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
          // Which flat paid: «Квартплата за 2026-10» alone did not tell one order of the house from another.
          purpose: `Квартплата: ${caption} за ${periodLabel(row.period)}`,
          status: "posted",
          // The cash leg points back at its charge so liquidation can reverse the paid amount.
          paymentId: housingOrderLink(id),
        },
      });
      await writeAudit(
        tx,
        tenantId,
        actor,
        "pay_housing",
        "housing",
        id,
        `${caption} · ${periodLabel(row.period)}: ${formatMoney(body.amount, "TJS")} в «${account.name}», ${number}`,
      );
      return tx.housingCharge.findUniqueOrThrow({ where: { id } });
    });
    return toPlain(result);
  }

  /** A charge that already received money is corrected through the cash order, not by rewriting its history. */
  async updateCharge(tenantId: string, id: string, body: UpdateHousingChargeDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const row = await lockedCharge(tx, tenantId, id);
      if (Number(row.paid) > 0) {
        throw new ConflictException("По начислению есть оплата: сначала ликвидируйте кассовый ордер");
      }
      if (body.tariff === undefined) return row;
      const problem = housingTariffProblem(body.tariff);
      if (problem) throw new BadRequestException(problem);
      const before = { tariff: Number(row.tariffPerSqm), charged: Number(row.charged) };
      if (Math.abs(before.tariff - body.tariff) < 0.0001) return row;
      const charged = mul2(Number(row.areaSqm), body.tariff);
      const updated = await tx.housingCharge.update({ where: { id }, data: { tariffPerSqm: body.tariff, charged } });
      await writeAudit(
        tx,
        tenantId,
        actor,
        "update_housing_charge",
        "housing",
        id,
        `${await unitCaption(tx, row.unitId)} · ${periodLabel(row.period)}: тариф ${formatMoney(before.tariff)} → ${formatMoney(body.tariff)} с. за м², начислено ${formatMoney(before.charged)} → ${formatMoney(charged, "TJS")}`,
      );
      return updated;
    });
    return toPlain(result);
  }

  async removeCharge(tenantId: string, id: string, actor: string): Promise<unknown> {
    await prisma.$transaction(async (tx) => {
      const row = await lockedCharge(tx, tenantId, id);
      if (Number(row.paid) > 0) {
        throw new ConflictException("По начислению есть оплата: сначала ликвидируйте кассовый ордер");
      }
      await tx.housingCharge.delete({ where: { id } });
      await writeAudit(
        tx,
        tenantId,
        actor,
        "delete_housing_charge",
        "housing",
        id,
        `${await unitCaption(tx, row.unitId)} · ${periodLabel(row.period)}, начислено было ${formatMoney(Number(row.charged), "TJS")}`,
      );
    });
    return { id };
  }

  async updateRequest(tenantId: string, id: string, body: UpdateHousingRequestDto, actor: string): Promise<unknown> {
    const result = await prisma.$transaction(async (tx) => {
      const row = await ownedHousingRequest(tx, tenantId, id);
      if (body.unitId) await ownedUnit(tx, tenantId, body.unitId);
      if (body.phone !== undefined) {
        const problem = phoneProblem(body.phone);
        if (problem) throw new BadRequestException(problem);
      }
      const changed = [
        body.unitId !== undefined && body.unitId !== row.unitId ? "квартира" : null,
        body.phone !== undefined && body.phone !== row.phone ? "телефон" : null,
        body.text !== undefined && body.text !== row.text ? "текст" : null,
      ].filter((item): item is string => item !== null);
      if (changed.length === 0) return row;
      const updated = await tx.housingRequest.update({
        where: { id },
        data: {
          ...(body.unitId !== undefined ? { unitId: body.unitId } : {}),
          ...(body.text !== undefined ? { text: body.text } : {}),
          ...(body.phone !== undefined ? { phone: body.phone } : {}),
        },
      });
      await writeAudit(tx, tenantId, actor, "update_housing_request", "housing", id, `${await unitCaption(tx, updated.unitId)}: изменены ${changed.join(", ")}`);
      return updated;
    });
    return toPlain(result);
  }

  async removeRequest(tenantId: string, id: string, actor: string): Promise<unknown> {
    await prisma.$transaction(async (tx) => {
      const row = await ownedHousingRequest(tx, tenantId, id);
      await tx.housingRequest.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_housing_request", "housing", id, `${await unitCaption(tx, row.unitId)}: ${quote(row.text)}`);
    });
    return { id };
  }

  async addRequest(tenantId: string, body: CreateHousingRequestDto, actor: string): Promise<unknown> {
    const problem = phoneProblem(body.phone);
    if (problem) throw new BadRequestException(problem);
    const row = await prisma.$transaction(async (tx) => {
      const unit = await ownedUnit(tx, tenantId, body.unitId);
      const contract = await ownerOfUnit(tx, tenantId, unit.id);
      const created = await tx.housingRequest.create({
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
      await writeAudit(tx, tenantId, actor, "create_housing_request", "housing", created.id, `${await unitCaption(tx, unit.id)}: ${quote(body.text)}`);
      return created;
    });
    return toPlain(row);
  }

  /** Closing twice is harmless, but only the first close is written to the journal. */
  async closeRequest(tenantId: string, id: string, actor: string): Promise<unknown> {
    const row = await prisma.$transaction(async (tx) => {
      const request = await ownedHousingRequest(tx, tenantId, id);
      const closed = await tx.housingRequest.updateMany({ where: { id, status: "open" }, data: { status: "done" } });
      if (closed.count > 0) {
        await writeAudit(tx, tenantId, actor, "close_housing_request", "housing", id, `${await unitCaption(tx, request.unitId)}: ${quote(request.text)}`);
      }
      return tx.housingRequest.findUniqueOrThrow({ where: { id } });
    });
    return toPlain(row);
  }
}
