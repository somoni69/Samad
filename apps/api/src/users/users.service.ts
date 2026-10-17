import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { prisma, type Prisma } from "@wedom/db";
import { MIN_PASSWORD } from "@wedom/shared";
import { newId } from "../common/ids";
import { hashPassword } from "../common/password";
import { toPlain } from "../common/plain";
import { writeAudit } from "../common/ledger";
import type { CreateUserDto } from "./create-user.dto";

/** passwordHash must never reach a response, so every read selects the public fields explicitly. */
const PUBLIC_USER = {
  id: true,
  employeeId: true,
  email: true,
  phone: true,
  role: true,
  active: true,
  employee: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  async list(tenantId: string): Promise<unknown> {
    const rows = await prisma.user.findMany({
      where: { tenantId },
      orderBy: { email: "asc" },
      select: PUBLIC_USER,
    });
    return toPlain(rows);
  }

  /** demoStore.addUser: an employee and a user with a hashed password; the email is unique inside the tenant. */
  async create(tenantId: string, body: CreateUserDto, actor: string): Promise<unknown> {
    const fullName = body.fullName.trim();
    const email = body.email.trim().toLowerCase();
    if (!fullName || !email.includes("@")) throw new BadRequestException("Нужны ФИО и почта");
    if (body.password.length < MIN_PASSWORD) {
      throw new BadRequestException(`Пароль должен быть не короче ${MIN_PASSWORD} символов`);
    }

    return prisma.$transaction(async (tx) => {
      const duplicate = await tx.user.findFirst({
        where: { tenantId, email: { equals: email, mode: "insensitive" } },
        select: { id: true },
      });
      if (duplicate) throw new ConflictException("Такая почта уже есть");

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
          passwordHash: hashPassword(body.password),
        },
        select: PUBLIC_USER,
      });
      await writeAudit(tx, tenantId, actor, "add_user", "user", user.id, email);

      return toPlain({ ok: true, user });
    });
  }
}
