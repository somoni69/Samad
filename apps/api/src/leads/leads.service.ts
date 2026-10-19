import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { todayIso } from "../common/clock";
import { newId } from "../common/ids";
import { toPlain } from "../common/plain";
import { ownedEmployee, ownedLead, ownedProject } from "../common/tenant-scope";
import type { CreateLeadDto } from "./lead.dto";

@Injectable()
export class LeadsService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.lead.findMany({
      where: { tenantId },
      orderBy: [{ clientName: "asc" }, { id: "asc" }],
      include: { notes: { orderBy: { at: "desc" } } },
    });
    return toPlain(rows);
  }

  /** Same defaults as demoStore.addLead; the project and the manager must belong to this tenant. */
  async create(tenantId: string, body: CreateLeadDto): Promise<unknown> {
    await ownedProject(prisma, tenantId, body.projectId);
    await ownedEmployee(prisma, tenantId, body.managerId);
    const created = await prisma.lead.create({
      data: {
        id: newId("ld"),
        tenantId,
        stage: "new",
        clientName: body.clientName,
        phone: body.phone,
        source: body.source,
        projectId: body.projectId,
        roomsLabel: body.roomsLabel,
        budget: body.budget,
        budgetCurrency: "USD",
        managerId: body.managerId,
        nextFollowupAt: todayIso(),
        waiting: true,
      },
      include: { notes: true },
    });
    return toPlain(created);
  }

  async move(tenantId: string, id: string, stage: string): Promise<unknown> {
    await ownedLead(prisma, tenantId, id);
    await prisma.lead.update({ where: { id }, data: { stage } });
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id }, include: { notes: true } });
    return toPlain(lead);
  }
}
