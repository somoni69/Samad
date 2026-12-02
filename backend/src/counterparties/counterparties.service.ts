import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import type { CreateCounterpartyDto } from "./create-counterparty.dto";
import type { UpdateCounterpartyDto } from "./update-counterparty.dto";

@Injectable()
export class CounterpartiesService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.counterparty.findMany({ where: { tenantId }, orderBy: [{ name: "asc" }, { id: "asc" }] });
    return toPlain(rows);
  }

  async create(tenantId: string, body: CreateCounterpartyDto): Promise<unknown> {
    const row = await prisma.counterparty.create({ data: { id: newId("cp"), tenantId, ...body } });
    return toPlain(row);
  }

  async update(tenantId: string, id: string, body: UpdateCounterpartyDto, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.counterparty.findFirst({ where: { id, tenantId } });
      if (!existing) throw new NotFoundException("Контрагент не найден");
      const row = await tx.counterparty.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.inn !== undefined ? { inn: body.inn } : {}),
          ...(body.contact !== undefined ? { contact: body.contact } : {}),
          ...(body.phone !== undefined ? { phone: body.phone } : {}),
          ...(body.specialty !== undefined ? { specialty: body.specialty } : {}),
        },
      });
      await writeAudit(tx, tenantId, actor, "update_counterparty", "counterparty", id, row.name);
      return toPlain(row);
    });
  }

  /** Invoices and cash orders keep the supplier name in history, so a used counterparty is not deleted. */
  async remove(tenantId: string, id: string, actor: string): Promise<unknown> {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.counterparty.findFirst({ where: { id, tenantId } });
      if (!existing) throw new NotFoundException("Контрагент не найден");
      const [invoices, cash] = await Promise.all([
        tx.supplierInvoice.count({ where: { tenantId, counterpartyId: id } }),
        tx.cashTransaction.count({ where: { tenantId, counterpartyId: id } }),
      ]);
      if (invoices > 0 || cash > 0) {
        throw new ConflictException("У контрагента есть накладные или платежи: удаление запрещено, история сохраняется");
      }
      await tx.counterparty.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_counterparty", "counterparty", id, existing.name);
    });
    return { id };
  }
}
