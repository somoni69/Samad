import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { prisma, Prisma } from "@wedom/db";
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

  /** Staff emails are one sign-in identity across the whole installation, not per tenant. */
  async create(tenantId: string, body: CreateUserDto, actor: string): Promise<unknown> {
    const fullName = body.fullName.trim();
    const email = body.email.trim().toLowerCase();
    if (!fullName || !email.includes("@")) throw new BadRequestException("Нужны ФИО и почта");
    if (body.password.length < MIN_PASSWORD) {
      throw new BadRequestException(`Пароль должен быть не короче ${MIN_PASSWORD} символов`);
    }

    try {
      return await prisma.$transaction(async (tx) => {
        const duplicate = await tx.user.findUnique({ where: { email }, select: { id: true } });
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
            // The director creates the account with a password, so this address is vouched for by the company.
            emailVerified: true,
            passwordHash: hashPassword(body.password),
          },
          select: PUBLIC_USER,
        });
        await writeAudit(tx, tenantId, actor, "add_user", "user", user.id, email);

        return toPlain({ ok: true, user });
      });
    } catch (error) {
      // The unique index is the final arbiter when two requests race past the lookup above.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Такая почта уже есть");
      }
      throw error;
    }
  }
}
