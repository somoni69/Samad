import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { prisma, Prisma } from "@wedom/db";
import { MIN_PASSWORD, phoneKey, type Role } from "@wedom/shared";
import { newId } from "../common/ids";
import { assertSeatAvailable } from "../common/licence";
import { hashPassword } from "../common/password";
import { toPlain } from "../common/plain";
import { writeAudit } from "../common/ledger";
import { ownedUser } from "../common/tenant-scope";
import type { CreateUserDto, UpdateUserDto } from "./create-user.dto";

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

/** The phone is the sign-in identity: one active account per number across every company. */
async function assertPhoneFree(tx: Prisma.TransactionClient, key: string, exceptId: string | null): Promise<void> {
  const clash = await tx.user.findFirst({
    where: { phoneKey: key, active: true, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  if (clash) throw new ConflictException("Этот телефон уже привязан к другой учётной записи");
}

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
    const key = phoneKey(body.phone);
    if (!key) throw new BadRequestException("Телефон: +992 и 9 цифр — по нему сотрудник входит в CRM");
    const password = body.password ?? "";
    if (password && password.length < MIN_PASSWORD) throw new BadRequestException(`Пароль должен быть не короче ${MIN_PASSWORD} символов`);

    try {
      return await prisma.$transaction(async (tx) => {
        const duplicate = await tx.user.findUnique({ where: { email }, select: { id: true } });
        if (duplicate) throw new ConflictException("Такая почта уже есть");
        await assertPhoneFree(tx, key, null);
        await assertSeatAvailable(tx, tenantId);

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
            phoneKey: key,
            role: body.role,
            active: true,
            emailVerified: false,
            passwordHash: password ? hashPassword(password) : null,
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

  async update(tenantId: string, id: string, body: UpdateUserDto, actor: string, currentUserId: string): Promise<unknown> {
    try {
      return await prisma.$transaction(async (tx) => {
        const user = await ownedUser(tx, tenantId, id);
        const email = body.email?.trim().toLowerCase() ?? user.email;
        const phone = body.phone?.trim() ?? user.phone;
        const role = (body.role ?? user.role) as Role;
        const active = body.active ?? user.active;
        if (email !== user.email) {
          const clash = await tx.user.findUnique({ where: { email }, select: { id: true } });
          if (clash) throw new ConflictException("Такая почта уже есть");
        }
        // A switched-off account may keep an old, unusable phone; an active one must be reachable by SMS.
        const key = phoneKey(phone);
        if (!key && active) throw new BadRequestException("Телефон: +992 и 9 цифр — по нему сотрудник входит в CRM");
        if (key && active) await assertPhoneFree(tx, key, id);
        // Editing one's own row is how an admin locks themselves out of the whole tenant.
        if (id === currentUserId && (role !== user.role || active !== user.active)) {
          throw new ConflictException("Нельзя менять роль или доступ собственного аккаунта");
        }
        await this.guardLastDirector(tx, tenantId, user, role, active);
        // Switching a disabled account back on takes a seat like a new one.
        if (active && !user.active) await assertSeatAvailable(tx, tenantId);

        const row = await tx.user.update({ where: { id }, data: { email, phone, phoneKey: key, role, active }, select: PUBLIC_USER });
        // The sign-in phone and the staff card must not drift apart, exactly as on creation.
        if (phone !== user.phone) await tx.employee.update({ where: { id: user.employeeId }, data: { phone } });
        await writeAudit(tx, tenantId, actor, "update_user", "user", id, `${email}/${role}${active ? "" : "/отключён"}`);
        return toPlain(row);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Такая почта уже есть");
      }
      throw error;
    }
  }



  /** A password set by the director: the hash changes and every live session of that person ends. */
  async setPassword(tenantId: string, id: string, password: string, actor: string): Promise<{ ok: true }> {
    if (password.length < MIN_PASSWORD) throw new BadRequestException(`Пароль должен быть не короче ${MIN_PASSWORD} символов`);
    const user = await ownedUser(prisma, tenantId, id);
    await prisma.user.update({ where: { id }, data: { passwordHash: hashPassword(password) } });
    await prisma.staffSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await writeAudit(prisma, tenantId, actor, "reset_password", "user", id, user.email);
    return { ok: true };
  }

  /** The staff card survives: removing a login must not erase payroll and contract history. */
  async remove(tenantId: string, id: string, actor: string, currentUserId: string): Promise<unknown> {
    if (id === currentUserId) throw new ConflictException("Нельзя удалить собственный аккаунт");
    return prisma.$transaction(async (tx) => {
      const user = await ownedUser(tx, tenantId, id);
      await this.guardLastDirector(tx, tenantId, user, user.role as Role, false);
      await tx.user.delete({ where: { id } });
      await writeAudit(tx, tenantId, actor, "delete_user", "user", id, user.email);
      return { id };
    });
  }

  private async guardLastDirector(
    tx: Prisma.TransactionClient,
    tenantId: string,
    user: { id: string; role: string; active: boolean },
    role: Role,
    active: boolean,
  ): Promise<void> {
    if (user.role !== "director" || !user.active) return;
    if (role === "director" && active) return;
    const others = await tx.user.count({ where: { tenantId, role: "director", active: true, id: { not: user.id } } });
    if (others === 0) throw new ConflictException("В компании должен остаться хотя бы один активный директор");
  }
}
