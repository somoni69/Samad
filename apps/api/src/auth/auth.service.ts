import { BadRequestException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { prisma } from "@wedom/db";
import { MIN_PASSWORD } from "@wedom/shared";
import { allowedActions } from "../common/permissions";
import { hashPassword, verifyPassword } from "../common/password";
import type { AuthUser } from "./auth-user";

export function publicProfile(user: AuthUser) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

@Injectable()
export class AuthService {
  constructor(private readonly jwt: JwtService) {}

  /** Staff sign-in by email and password; the seeded demo accounts share one demo password until it is changed. */
  async login(email: string, password: string): Promise<unknown> {
    const user = await prisma.user.findFirst({
      where: { email: { equals: email.trim(), mode: "insensitive" }, active: true },
      include: { employee: true },
    });
    // One message for both failures, so the endpoint cannot be used to enumerate staff emails.
    if (!user || !verifyPassword(password, user.passwordHash)) throw new UnauthorizedException("Неверная почта или пароль");
    const token = await this.jwt.signAsync({ sub: user.id, role: user.role });
    return {
      token,
      user: { id: user.id, name: user.employee.fullName, email: user.email, role: user.role },
    };
  }

  /** Profile plus the rights this role actually has; the UI hides controls with it and the API enforces the same matrix. */
  async me(user: AuthUser): Promise<unknown> {
    return { ...publicProfile(user), permissions: await allowedActions(user.tenantId, user.role) };
  }

  async changePassword(user: AuthUser, current: string, next: string): Promise<unknown> {
    if (next.length < MIN_PASSWORD) throw new BadRequestException(`Пароль должен быть не короче ${MIN_PASSWORD} символов`);
    const row = await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
    if (!row || !verifyPassword(current, row.passwordHash)) throw new UnauthorizedException("Текущий пароль неверный");
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: hashPassword(next) } });
    return { ok: true };
  }
}
