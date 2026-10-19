import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { prisma } from "@wedom/db";
import { jwtSecret } from "../auth/auth.module";

/** Buyer tokens are signed with a different secret than staff JWTs, so neither kind is accepted on the other's routes. */
export function portalSecret(): string {
  return `${jwtSecret()}:portal`;
}

export interface PortalBuyer {
  clientId: string;
}

@Injectable()
export class PortalGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ headers: Record<string, string | undefined>; portal?: PortalBuyer }>();
    const [scheme, token] = (request.headers.authorization ?? "").split(" ");
    if (scheme !== "Bearer" || !token) throw new UnauthorizedException("Нет токена доступа");
    let payload: { sub: string; typ?: string };
    try {
      payload = await this.jwt.verifyAsync<{ sub: string; typ?: string }>(token, { secret: portalSecret() });
    } catch {
      throw new UnauthorizedException("Токен недействителен или истёк");
    }
    if (payload.typ !== "portal") throw new UnauthorizedException("Токен недействителен");
    const client = await prisma.client.findUnique({
      where: { id: payload.sub },
      select: { id: true, portalActive: true, portalSession: { select: { clientId: true } } },
    });
    // Issuing a new code or closing the cabinet deletes the session row, so old buyer tokens stop working.
    if (!client || !client.portalActive || !client.portalSession) throw new UnauthorizedException("Кабинет покупателя закрыт");
    request.portal = { clientId: client.id };
    return true;
  }
}
