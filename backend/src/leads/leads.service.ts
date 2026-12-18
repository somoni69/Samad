import { BadRequestException, Injectable } from "@nestjs/common";
import { normalizePhone, phoneProblem } from "@wedom/shared";
import { prisma } from "@wedom/db";
import { nowStamp, todayIso } from "../common/clock";
import { newId } from "../common/ids";
import { writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedEmployee, ownedLead, ownedProject } from "../common/tenant-scope";
import type { CreateLeadDto, CreateLeadNoteDto, UpdateLeadDto } from "./lead.dto";

/** Этапы воронки словами: в журнале «Новая → Договор», а не ключи. */
const LEAD_STAGE_LABEL: Record<string, string> = {
  new: "Новая",
  progress: "В работе",
  showing: "Показ",
  reserve: "Бронь",
  contract: "Договор",
  lost: "Отказ",
};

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

  /** The project and the manager must belong to this tenant. */
  async create(tenantId: string, body: CreateLeadDto, actor: string): Promise<unknown> {
    const problem = phoneProblem(body.phone);
    if (problem) throw new BadRequestException(problem);
    await ownedProject(prisma, tenantId, body.projectId);
    await ownedEmployee(prisma, tenantId, body.managerId);
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.lead.create({
      data: {
        id: newId("ld"),
        tenantId,
        stage: "new",
        clientName: body.clientName,
        phone: normalizePhone(body.phone),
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
      await writeAudit(tx, tenantId, actor, "add_lead", "lead", row.id, `${row.clientName} · ${row.phone}`);
      return row;
    });
    return toPlain(created);
  }

  async move(tenantId: string, id: string, stage: string, actor: string): Promise<unknown> {
    const before = await ownedLead(prisma, tenantId, id);
    await prisma.$transaction(async (tx) => {
      // Закрытый лид («Договор», «Отказ») больше не ждёт ответа и не висит в напоминаниях.
      const closed = stage === "contract" || stage === "lost";
      await tx.lead.update({ where: { id }, data: { stage, ...(closed ? { waiting: false, nextFollowupAt: null } : {}) } });
      if (before.stage !== stage) {
        await writeAudit(tx, tenantId, actor, "move_lead", "lead", id, `${before.clientName}: ${LEAD_STAGE_LABEL[before.stage] ?? before.stage} → ${LEAD_STAGE_LABEL[stage] ?? stage}`);
      }
    });
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id }, include: { notes: true } });
    return toPlain(lead);
  }

  async update(tenantId: string, id: string, body: UpdateLeadDto, actor: string): Promise<unknown> {
    await ownedLead(prisma, tenantId, id);
    const problem = body.phone !== undefined ? phoneProblem(body.phone) : null;
    if (problem) throw new BadRequestException(problem);
    if (body.projectId !== undefined) await ownedProject(prisma, tenantId, body.projectId);
    if (body.managerId !== undefined) await ownedEmployee(prisma, tenantId, body.managerId);
    const lead = await prisma.lead.update({
      where: { id },
      data: {
        ...(body.clientName !== undefined ? { clientName: body.clientName } : {}),
        ...(body.phone !== undefined ? { phone: normalizePhone(body.phone) } : {}),
        ...(body.source !== undefined ? { source: body.source } : {}),
        ...(body.projectId !== undefined ? { projectId: body.projectId } : {}),
        ...(body.roomsLabel !== undefined ? { roomsLabel: body.roomsLabel } : {}),
        ...(body.budget !== undefined ? { budget: body.budget } : {}),
        ...(body.managerId !== undefined ? { managerId: body.managerId } : {}),
        ...(body.nextFollowupAt !== undefined ? { nextFollowupAt: body.nextFollowupAt } : {}),
        ...(body.waiting !== undefined ? { waiting: body.waiting } : {}),
      },
      include: { notes: true },
    });
    await writeAudit(prisma, tenantId, actor, "update_lead", "lead", id, null);
    return toPlain(lead);
  }

  /** A contact note and the next step are written together: history plus follow-up cannot drift apart. */
  async addNote(tenantId: string, id: string, body: CreateLeadNoteDto, actor: string): Promise<unknown> {
    await ownedLead(prisma, tenantId, id);
    return prisma.$transaction(async (tx) => {
      await tx.leadNote.create({
        data: { id: newId("ln"), leadId: id, at: nowStamp(), author: actor, text: body.text },
      });
      const lead = await tx.lead.update({
        where: { id },
        data: {
          waiting: body.waiting ?? false,
          ...(body.nextFollowupAt !== undefined ? { nextFollowupAt: body.nextFollowupAt } : {}),
        },
        include: { notes: { orderBy: { at: "desc" } } },
      });
      await writeAudit(tx, tenantId, actor, "add_lead_note", "lead", id, body.text.slice(0, 200));
      return toPlain(lead);
    });
  }

  async remove(tenantId: string, id: string, actor: string): Promise<unknown> {
    const lead = await ownedLead(prisma, tenantId, id);
    await prisma.$transaction(async (tx) => {
      await tx.leadNote.deleteMany({ where: { leadId: id } });
      await tx.lead.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_lead", "lead", id, `${lead.clientName} · ${lead.phone}`);
    });
    return { id };
  }
}
