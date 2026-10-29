import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma, Prisma } from "@wedom/db";
import { tenantProfile } from "../auth/auth.service";
import { writeAudit } from "../common/ledger";
import type { UpdateTenantDto } from "./tenants.dto";

/** The same card the auth endpoints return, so the company form and the session payload agree. */
export interface TenantProfile {
  id: string;
  name: string;
  inn: string;
  city: string;
  baseCurrency: string;
  secondaryCurrency: string;
  tariffPerUnit: number;
  minAnnualFee: number;
  status: string;
}

interface TenantRow {
  id: string;
  name: string;
  inn: string;
  city: string;
  baseCurrency: string;
  secondaryCurrency: string;
  tariffPerUnit: Prisma.Decimal | number;
  minAnnualFee: Prisma.Decimal | number;
  status: string;
}

@Injectable()
export class TenantsService {
  /**
   * Edits the company card of the caller's own tenant. The tenant id comes from the session only,
   * and only the fields that really carry a new value are written.
   */
  async update(
    tenantId: string,
    body: UpdateTenantDto,
    actor: string,
  ): Promise<{ ok: true; tenant: TenantProfile }> {
    return prisma.$transaction(async (tx) => {
      const current = await tx.tenant.findUnique({ where: { id: tenantId } });
      if (!current) throw new NotFoundException("Компания не найдена");

      const data: {
        name?: string;
        inn?: string;
        city?: string;
        tariffPerUnit?: number;
        minAnnualFee?: number;
      } = {};
      const changed: string[] = [];

      if (body.name != null) {
        const name = body.name.trim();
        if (name !== current.name) {
          data.name = name;
          changed.push("name");
        }
      }
      if (body.inn != null) {
        const inn = body.inn.trim();
        if (inn !== current.inn) {
          data.inn = inn;
          changed.push("inn");
        }
      }
      if (body.city != null) {
        const city = body.city.trim();
        if (city !== current.city) {
          data.city = city;
          changed.push("city");
        }
      }
      if (body.tariffPerUnit != null) {
        const tariff = body.tariffPerUnit;
        if (tariff !== Number(current.tariffPerUnit)) {
          data.tariffPerUnit = tariff;
          changed.push("tariffPerUnit");
        }
      }
      if (body.minAnnualFee != null) {
        const fee = body.minAnnualFee;
        if (fee !== Number(current.minAnnualFee)) {
          data.minAnnualFee = fee;
          changed.push("minAnnualFee");
        }
      }

      // Nothing moved: the card is already as asked, so no row is touched and no audit line is written.
      if (changed.length === 0) return { ok: true as const, tenant: tenantProfile(current) };

      const updated = await tx.tenant.update({ where: { id: tenantId }, data });
      await writeAudit(tx, tenantId, actor, "update_tenant", "tenant", tenantId, changed.join(", "));
      return { ok: true as const, tenant: tenantProfile(updated) };
    });
  }
}
