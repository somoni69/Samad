import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { birthDateProblem, innProblem, normalizePhone, pastDateProblem, phoneMatchKey, phoneProblem } from "@wedom/shared";
import { todayIso } from "../common/clock";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedClient } from "../common/tenant-scope";
import type { CreateClientDto } from "./create-client.dto";
import type { UpdateClientDto } from "./update-client.dto";

/** Phone, INN and dates are checked here too: the API is reachable without the form. */
function checkClientFields(body: { phone?: string; inn?: string; birthDate?: string; passportIssuedAt?: string }): void {
  const today = todayIso();
  const problem =
    (body.phone !== undefined ? phoneProblem(body.phone) : null) ??
    innProblem(body.inn ?? "") ??
    birthDateProblem(body.birthDate ?? "", today) ??
    pastDateProblem(body.passportIssuedAt ?? "", today, "Дата выдачи паспорта");
  if (problem) throw new BadRequestException(problem);
}

/** «+992 90 123 45 67» and «901234567» are one phone: the buyer signs in to the cabinet with it. */
async function refuseClash(tenantId: string, selfId: string | null, phone: string, passportSeries: string): Promise<void> {
  const key = phoneMatchKey(phone);
  const others = await prisma.client.findMany({
    where: { tenantId, ...(selfId ? { id: { not: selfId } } : {}) },
    select: { fullName: true, phone: true, passportSeries: true },
  });
  const samePhone = others.find((row) => phoneMatchKey(row.phone) === key);
  if (samePhone) throw new ConflictException(`Клиент с этим телефоном уже есть: ${samePhone.fullName}. Откройте его карточку в списке клиентов.`);
  const series = passportSeries.trim().toUpperCase();
  const samePassport = series ? others.find((row) => row.passportSeries.trim().toUpperCase() === series) : undefined;
  if (samePassport) throw new ConflictException(`Клиент с этим паспортом уже есть: ${samePassport.fullName}`);
}

@Injectable()
export class ClientsService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.client.findMany({ where: { tenantId }, orderBy: { fullName: "asc" } });
    return toPlain(rows);
  }

  /** A phone or passport series clash inside the tenant is refused; the phone is compared by its digits. */
  async create(tenantId: string, body: CreateClientDto, actor: string): Promise<unknown> {
    const passportSeries = body.passportSeries ?? "";
    checkClientFields(body);
    await refuseClash(tenantId, null, body.phone, passportSeries);
    const created = await prisma.client.create({
      data: {
        id: newId("cl"),
        tenantId,
        fullName: body.fullName,
        phone: normalizePhone(body.phone),
        birthDate: body.birthDate ?? "",
        passportSeries,
        passportIssuedBy: body.passportIssuedBy ?? "",
        passportIssuedAt: body.passportIssuedAt ?? "",
        inn: body.inn ?? "",
        address: body.address ?? "",
        note: "",
        portalActive: false,
      },
    });
    await writeAudit(prisma, tenantId, actor, "add_client", "client", created.id, `${created.fullName} · ${created.phone}`);
    return toPlain(created);
  }

  async update(tenantId: string, id: string, body: UpdateClientDto, actor: string): Promise<unknown> {
    const client = await ownedClient(prisma, tenantId, id);
    const phone = body.phone ?? client.phone;
    const passportSeries = body.passportSeries ?? client.passportSeries;
    checkClientFields(body);
    await refuseClash(tenantId, id, phone, passportSeries);
    const updated = await prisma.client.update({
      where: { id },
      data: {
        ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
        ...(body.phone !== undefined ? { phone: normalizePhone(body.phone) } : {}),
        ...(body.birthDate !== undefined ? { birthDate: body.birthDate } : {}),
        ...(body.passportSeries !== undefined ? { passportSeries: body.passportSeries } : {}),
        ...(body.passportIssuedBy !== undefined ? { passportIssuedBy: body.passportIssuedBy } : {}),
        ...(body.passportIssuedAt !== undefined ? { passportIssuedAt: body.passportIssuedAt } : {}),
        ...(body.inn !== undefined ? { inn: body.inn } : {}),
        ...(body.address !== undefined ? { address: body.address } : {}),
        ...(body.note !== undefined ? { note: body.note } : {}),
      },
    });
    await writeAudit(prisma, tenantId, actor, "update_client", "client", id, null);
    return toPlain(updated);
  }

  /** Only a client without contracts and payments may be removed; financial history is never deleted with the card. */
  async remove(tenantId: string, id: string, actor: string): Promise<unknown> {
    await ownedClient(prisma, tenantId, id);
    const [contracts, payments] = await Promise.all([
      prisma.contract.count({ where: { tenantId, clientId: id } }),
      prisma.clientPayment.count({ where: { tenantId, clientId: id } }),
    ]);
    if (contracts > 0 || payments > 0) {
      throw new ConflictException("У клиента есть договоры или платежи: карточку нельзя удалить, история сохраняется");
    }
    await prisma.$transaction(async (tx) => {
      await tx.portalSession.deleteMany({ where: { clientId: id } });
      await tx.appRecord.deleteMany({ where: { tenantId, kind: "portal_access", key: id } });
      await tx.client.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_client", "client", id, null);
    });
    return { id };
  }
}
