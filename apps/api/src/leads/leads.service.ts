import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { todayIso } from "../common/clock";
import { newId } from "../common/ids";
import { writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedEmployee, ownedLead, ownedProject } from "../common/tenant-scope";
import type { CreateLeadDto, UpdateLeadDto } from "./lead.dto";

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

  async update(tenantId: string, id: string, body: UpdateLeadDto, actor: string): Promise<unknown> {
    await ownedLead(prisma, tenantId, id);
    if (body.projectId !== undefined) await ownedProject(prisma, tenantId, body.projectId);
    if (body.managerId !== undefined) await ownedEmployee(prisma, tenantId, body.managerId);
    const lead = await prisma.lead.update({
      where: { id },
      data: {
        ...(body.clientName !== undefined ? { clientName: body.clientName } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        ...(body.source !== undefined ? { source: body.source } : {}),
        ...(body.projectId !== undefined ? { projectId: body.projectId } : {}),
        ...(body.roomsLabel !== undefined ? { roomsLabel: body.roomsLabel } : {}),
        ...(body.budget !== undefined ? { budget: body.budget } : {}),
        ...(body.managerId !== undefined ? { managerId: body.managerId } : {}),
      },
      include: { notes: true },
    });
    await writeAudit(prisma, tenantId, actor, "update_lead", "lead", id, null);
    return toPlain(lead);
  }

  async remove(tenantId: string, id: string, actor: string): Promise<unknown> {
    await ownedLead(prisma, tenantId, id);
    await prisma.$transaction(async (tx) => {
      await tx.leadNote.deleteMany({ where: { leadId: id } });
      await tx.lead.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_lead", "lead", id, null);
    });
    return { id };
  }
}
