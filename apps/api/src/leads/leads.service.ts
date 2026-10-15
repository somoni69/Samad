import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { TODAY } from "@wedom/shared";
import { newId } from "../common/ids";
import { toPlain } from "../common/plain";
import { requireTenantId } from "../common/tenant";
import type { CreateLeadDto } from "./lead.dto";

@Injectable()
export class LeadsService {
  async list(): Promise<unknown> {
    const rows = await prisma.lead.findMany({ orderBy: [{ clientName: "asc" }, { id: "asc" }], include: { notes: { orderBy: { at: "desc" } } } });
    return toPlain(rows);
  }

  /** Same defaults as demoStore.addLead. */
  async create(body: CreateLeadDto): Promise<unknown> {
    const tenantId = await requireTenantId();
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
        nextFollowupAt: TODAY,
        waiting: true,
      },
      include: { notes: true },
    });
    return toPlain(created);
  }

  async move(id: string, stage: string): Promise<unknown> {
    const found = await prisma.lead.updateMany({ where: { id }, data: { stage } });
    if (found.count === 0) throw new NotFoundException("Lead not found");
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id }, include: { notes: true } });
    return toPlain(lead);
  }
}
