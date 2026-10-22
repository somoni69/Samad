import { ConflictException, Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedClient } from "../common/tenant-scope";
import type { CreateClientDto } from "./create-client.dto";
import type { UpdateClientDto } from "./update-client.dto";

@Injectable()
export class ClientsService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.client.findMany({ where: { tenantId }, orderBy: { fullName: "asc" } });
    return toPlain(rows);
  }

  /** Same rules as demoStore.addClient: a phone or passport series clash inside the tenant is refused. */
  async create(tenantId: string, body: CreateClientDto): Promise<unknown> {
    const passportSeries = body.passportSeries ?? "";
    const clash = await prisma.client.findFirst({
      where: { tenantId, OR: [{ phone: body.phone }, ...(passportSeries ? [{ passportSeries }] : [])] },
      select: { id: true },
    });
    if (clash) throw new ConflictException("Клиент с таким телефоном или паспортом уже есть");
    const created = await prisma.client.create({
      data: {
        id: newId("cl"),
        tenantId,
        fullName: body.fullName,
        phone: body.phone,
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
    return toPlain(created);
  }

  async update(tenantId: string, id: string, body: UpdateClientDto, actor: string): Promise<unknown> {
    const client = await ownedClient(prisma, tenantId, id);
    const phone = body.phone ?? client.phone;
    const passportSeries = body.passportSeries ?? client.passportSeries;
    const clash = await prisma.client.findFirst({
      where: {
        tenantId,
        id: { not: id },
        OR: [{ phone }, ...(passportSeries ? [{ passportSeries }] : [])],
      },
      select: { id: true },
    });
    if (clash) throw new ConflictException("Клиент с таким телефоном или паспортом уже есть");
    const updated = await prisma.client.update({
      where: { id },
      data: {
        ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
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
