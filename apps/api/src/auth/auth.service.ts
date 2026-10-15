import { Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { prisma } from "@wedom/db";
import type { AuthUser } from "./auth-user";

export function publicProfile(user: AuthUser) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

@Injectable()
export class AuthService {
  constructor(private readonly jwt: JwtService) {}

  /** DEMO ONLY: passwordless, email-only login (mirrors demoStore.login). Replace before production. */
  async login(email: string): Promise<unknown> {
    const user = await prisma.user.findFirst({
      where: { email: { equals: email.trim(), mode: "insensitive" }, active: true },
      include: { employee: true },
    });
    if (!user) throw new UnauthorizedException("User not found");
    const token = await this.jwt.signAsync({ sub: user.id, role: user.role });
    return {
      token,
      user: { id: user.id, name: user.employee.fullName, email: user.email, role: user.role },
    };
  }
}
