import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { toPlain } from "../common/plain";
import { requireTenantId } from "../common/tenant";
import type { CreateEmployeeDto } from "./create-employee.dto";

@Injectable()
export class EmployeesService {
  async list(): Promise<unknown> {
    const rows = await prisma.employee.findMany({ orderBy: [{ fullName: "asc" }, { id: "asc" }] });
    return toPlain(rows);
  }

  async create(body: CreateEmployeeDto): Promise<unknown> {
    const tenantId = await requireTenantId();
    const row = await prisma.employee.create({
      data: { id: newId("emp"), tenantId, ...body, salesPercent: 0, status: "active" },
    });
    return toPlain(row);
  }
}
