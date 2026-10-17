import { ConflictException, Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { toPlain } from "../common/plain";
import type { CreateClientDto } from "./create-client.dto";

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
}
