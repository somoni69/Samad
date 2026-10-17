import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { toPlain } from "../common/plain";
import type { CreateEmployeeDto } from "./create-employee.dto";

@Injectable()
export class EmployeesService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.employee.findMany({ where: { tenantId }, orderBy: [{ fullName: "asc" }, { id: "asc" }] });
    return toPlain(rows);
  }

  async create(tenantId: string, body: CreateEmployeeDto): Promise<unknown> {
    const row = await prisma.employee.create({
      data: { id: newId("emp"), tenantId, ...body, salesPercent: 0, status: "active" },
    });
    return toPlain(row);
  }
}
