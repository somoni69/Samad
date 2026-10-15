import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { toPlain } from "../common/plain";

@Injectable()
export class EmployeesService {
  async list(): Promise<unknown> {
    const rows = await prisma.employee.findMany({ orderBy: [{ fullName: "asc" }, { id: "asc" }] });
    return toPlain(rows);
  }
}
