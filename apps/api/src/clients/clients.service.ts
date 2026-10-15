import { ConflictException, Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { toPlain } from "../common/plain";
import { requireTenantId } from "../common/tenant";
import type { CreateClientDto } from "./create-client.dto";

@Injectable()
export class ClientsService {
  async list(): Promise<unknown> {
    const rows = await prisma.client.findMany({ orderBy: { fullName: "asc" } });
    return toPlain(rows);
  }

  /** Same rules as demoStore.addClient: a phone or passport series clash is refused. */
  async create(body: CreateClientDto): Promise<unknown> {
    const tenantId = await requireTenantId();
    const passportSeries = body.passportSeries ?? "";
    const clash = await prisma.client.findFirst({
      where: { tenantId, OR: [{ phone: body.phone }, ...(passportSeries ? [{ passportSeries }] : [])] },
      select: { id: true },
    });
    if (clash) throw new ConflictException("Client with this phone or passport already exists");
    const created = await prisma.client.create({
      data: {
        id: newId("cl"),
        tenantId,
        fullName: body.fullName,
        phone: body.phone,
        birthDate: "1990-01-01",
        passportSeries,
        passportIssuedBy: "ОВД Худжанд",
        passportIssuedAt: "2019-01-01",
        inn: body.inn ?? "",
        address: body.address ?? "",
        note: "",
        portalActive: false,
      },
    });
    return toPlain(created);
  }
}
