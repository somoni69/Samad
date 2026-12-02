import { ConflictException, Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedEmployee } from "../common/tenant-scope";
import type { CreateEmployeeDto, UpdateEmployeeDto } from "./create-employee.dto";

@Injectable()
export class EmployeesService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.employee.findMany({ where: { tenantId }, orderBy: [{ fullName: "asc" }, { id: "asc" }] });
    return toPlain(rows);
  }

  async create(tenantId: string, body: CreateEmployeeDto, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const row = await tx.employee.create({
        data: { id: newId("emp"), tenantId, ...body, salesPercent: 0, status: "active" },
      });
      await writeAudit(tx, tenantId, actor, "add_employee", "employee", row.id, row.fullName);
      return toPlain(row);
    });
  }

  async update(tenantId: string, id: string, body: UpdateEmployeeDto, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const employee = await ownedEmployee(tx, tenantId, id);
      // A login outlives the card, so a dismissed person would still be able to sign in.
      if (body.status === "dismissed" && employee.status !== "dismissed") {
        const account = await tx.user.findFirst({ where: { employeeId: id, active: true }, select: { id: true } });
        if (account) throw new ConflictException("У сотрудника есть активная учётная запись: сначала отзовите доступ в «Пользователях»");
      }
      const row = await tx.employee.update({
        where: { id },
        data: {
          ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
          ...(body.position !== undefined ? { position: body.position } : {}),
          ...(body.department !== undefined ? { department: body.department } : {}),
          ...(body.phone !== undefined ? { phone: body.phone } : {}),
          ...(body.salaryTjs !== undefined ? { salaryTjs: body.salaryTjs } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
        },
      });
      await writeAudit(tx, tenantId, actor, "update_employee", "employee", id, row.fullName);
      return toPlain(row);
    });
  }

  /** Every document that names the employee keeps the id, so a staff with history is dismissed, not deleted. */
  async remove(tenantId: string, id: string, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const employee = await ownedEmployee(tx, tenantId, id);
      const blockers: [string, Promise<number>][] = [
        ["учётная запись", tx.user.count({ where: { employeeId: id } })],
        ["строки зарплаты", tx.payrollItem.count({ where: { employeeId: id } })],
        ["договоры", tx.contract.count({ where: { managerId: id } })],
        ["лиды", tx.lead.count({ where: { managerId: id } })],
        ["задачи", tx.workTask.count({ where: { assigneeId: id } })],
        ["имущество", tx.asset.count({ where: { molId: id } })],
        ["этапы работ", tx.constructionTask.count({ where: { responsibleId: id } })],
        ["блоки в роли прораба", tx.block.count({ where: { foremanId: id } })],
      ];
      const counts = await Promise.all(blockers.map(([, count]) => count));
      const labels = blockers.map(([label], index) => (counts[index] > 0 ? label : null)).filter(Boolean);
      if (labels.length > 0) throw new ConflictException(`У сотрудника есть ${labels.join(", ")}: удаление невозможно — снимите связи или переведите в «Уволены»`);
      await tx.employee.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_employee", "employee", id, employee.fullName);
      return { id };
    });
  }
}
