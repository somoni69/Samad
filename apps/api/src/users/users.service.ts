import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { newId } from "../common/ids";
import { toPlain } from "../common/plain";
import { requireTenantId } from "../common/tenant";
import type { CreateUserDto } from "./create-user.dto";

@Injectable()
export class UsersService {
  async list(): Promise<unknown> {
    const rows = await prisma.user.findMany({
      orderBy: { email: "asc" },
      include: { employee: true },
    });
    return toPlain(rows);
  }

  async create(body: CreateUserDto): Promise<unknown> {
    const fullName = body.fullName.trim();
    const email = body.email.trim().toLowerCase();
    if (!fullName || !email.includes("@")) {
      throw new BadRequestException("Full name and a valid email are required");
    }

    const tenantId = await requireTenantId();
    return prisma.$transaction(async (tx) => {
      const duplicate = await tx.user.findFirst({
        where: { tenantId, email: { equals: email, mode: "insensitive" } },
        select: { id: true },
      });
      if (duplicate) throw new ConflictException("Email already exists");

      const employee = await tx.employee.create({
        data: {
          id: newId("emp"),
          tenantId,
          fullName,
          position: body.position.trim() || "Сотрудник",
          department: "Офис",
          phone: body.phone.trim(),
          salaryTjs: 0,
          salesPercent: 0,
          status: "active",
        },
      });

      const user = await tx.user.create({
        data: {
          id: newId("usr"),
          tenantId,
          employeeId: employee.id,
          email,
          phone: body.phone.trim(),
          role: body.role,
          active: true,
        },
        include: { employee: true },
      });

      return toPlain({ ok: true, user });
    });
  }
}
