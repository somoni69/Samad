import { Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { prisma } from "@wedom/db";
import { phoneDigits } from "@wedom/shared";
import { todayIso } from "../common/clock";
import { writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { portalSecret } from "./portal.guard";

@Injectable()
export class PortalService {
  constructor(private readonly jwt: JwtService) {}

  /**
   * DEMO ONLY: passwordless phone login (there is no SMS gateway), same rules as demoStore.loginPortal: 9+ digits,
   * the number must be unique among buyers and the cabinet must be open. The tenant follows from the matched buyer.
   */
  async login(phone: string): Promise<unknown> {
    const needle = phoneDigits(phone);
    if (needle.length < 9) throw new UnauthorizedException("Номер не найден среди покупателей");
    const clients = await prisma.client.findMany({
      select: { id: true, fullName: true, phone: true, portalActive: true },
    });
    const matches = clients.filter((client) => phoneDigits(client.phone) === needle);
    if (matches.length === 0) throw new UnauthorizedException("Номер не найден среди покупателей");
    if (matches.length > 1) throw new UnauthorizedException("Номер-дубль. Вход закрыт, пока офис не разведёт карточки.");
    const client = matches[0];
    if (!client.portalActive) throw new UnauthorizedException("Кабинет для этого номера ещё не открыт");
    const lastSeen = `${todayIso()}T12:30:00`;
    await prisma.portalSession.upsert({
      where: { clientId: client.id },
      update: { lastSeen },
      create: { clientId: client.id, lastSeen, devices: 1 },
    });
    const token = await this.jwt.signAsync({ sub: client.id, typ: "portal" }, { secret: portalSecret(), expiresIn: "12h" });
    return { token, client: { id: client.id, fullName: client.fullName } };
  }

  /**
   * Everything the cabinet shows, strictly for this one client: own contracts, their schedule, own payments,
   * the own units with their block/project, housing charges of own units. Internal fields (managers, rates,
   * liquidation authors, budgets, facade, other clients) are never sent; construction progress only if the block shows it.
   */
  async me(clientId: string): Promise<unknown> {
    const client = await prisma.client.findUniqueOrThrow({
      where: { id: clientId },
      select: { id: true, fullName: true, phone: true, portalActive: true },
    });
    const contracts = await prisma.contract.findMany({ where: { clientId }, orderBy: { signedDate: "desc" } });
    const contractIds = contracts.map((row) => row.id);
    const unitIds = [...new Set(contracts.map((row) => row.unitId))];
    const [schedule, payments, units, charges] = await Promise.all([
      prisma.paymentScheduleItem.findMany({ where: { contractId: { in: contractIds } }, orderBy: [{ contractId: "asc" }, { installmentNumber: "asc" }] }),
      prisma.clientPayment.findMany({ where: { clientId, status: { in: ["posted", "liquidated"] } }, orderBy: [{ paidAt: "desc" }, { id: "desc" }] }),
      prisma.unit.findMany({ where: { id: { in: unitIds } } }),
      prisma.housingCharge.findMany({ where: { unitId: { in: unitIds } }, orderBy: { period: "desc" } }),
    ]);
    const blocks = await prisma.block.findMany({ where: { id: { in: [...new Set(units.map((row) => row.blockId))] } } });
    const projects = await prisma.project.findMany({ where: { id: { in: [...new Set(units.map((row) => row.projectId))] } } });

    return toPlain({
      today: todayIso(),
      client,
      contracts: contracts.map((row) => ({
        id: row.id, number: row.number, unitId: row.unitId, clientId: row.clientId, signedDate: row.signedDate, currency: row.currency,
        totalAmount: row.totalAmount, downPayment: row.downPayment, status: row.status,
      })),
      scheduleItems: schedule.map((row) => ({
        id: row.id, contractId: row.contractId, installmentNumber: row.installmentNumber, dueDate: row.dueDate,
        plannedAmount: row.plannedAmount, paidAmount: row.paidAmount,
      })),
      payments: payments.map((row) => ({
        id: row.id, contractId: row.contractId, unitId: row.unitId, clientId: row.clientId, paidAt: row.paidAt, paymentType: row.paymentType,
        currency: row.currency, amount: row.amount, purpose: row.purpose, status: row.status,
      })),
      units: units.map((row) => ({
        id: row.id, blockId: row.blockId, projectId: row.projectId, entrance: row.entrance, floor: row.floor, unitNumber: row.unitNumber,
        category: row.category, rooms: row.rooms, areaSqm: row.areaSqm, pricePerSqm: row.pricePerSqm, currency: row.currency, status: row.status,
      })),
      blocks: blocks.map((row) => ({
        id: row.id, projectId: row.projectId, name: row.name, floors: row.floors, entrances: row.entrances,
        showProgressToBuyers: row.showProgressToBuyers,
        ...(row.showProgressToBuyers
          ? { readinessPct: row.readinessPct, currentStage: row.currentStage, plannedCompletion: row.plannedCompletion, delayDays: row.delayDays }
          : {}),
      })),
      projects: projects.map((row) => ({ id: row.id, name: row.name, address: row.address })),
      housingCharges: charges.map((row) => ({
        id: row.id, unitId: row.unitId, period: row.period, areaSqm: row.areaSqm, tariffPerSqm: row.tariffPerSqm, charged: row.charged, paid: row.paid,
      })),
    });
  }

  /** Staff view for the cabinets page: only the sessions of this tenant's buyers. */
  async sessions(tenantId: string): Promise<unknown> {
    return toPlain(
      await prisma.portalSession.findMany({
        where: { client: { tenantId } },
        orderBy: [{ lastSeen: "desc" }, { clientId: "asc" }],
      }),
    );
  }

  /** demoStore.closePortalSession: the cabinet is switched off and the session removed. */
  async closeSession(tenantId: string, clientId: string, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const client = await tx.client.findFirst({ where: { id: clientId, tenantId }, select: { id: true } });
      if (!client) throw new NotFoundException("Покупатель не найден");
      await tx.client.update({ where: { id: clientId }, data: { portalActive: false } });
      await tx.portalSession.deleteMany({ where: { clientId } });
      await writeAudit(tx, tenantId, actor, "close_portal_session", "client", clientId, null);
      return { clientId, portalActive: false };
    });
  }
}
