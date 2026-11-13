import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Role } from "@wedom/shared";
import type { AuthUser } from "./auth-user";
import { IS_PUBLIC_KEY } from "./public.decorator";
import { BLOCKED_MESSAGE, BLOCKED_STATUS, isPlatformAdmin } from "../common/licence";
import { resolveStaffSession, sessionTokenFromCookie } from "../common/session";

interface RequestWithSession {
  headers: { cookie?: string };
  user?: AuthUser;
}

/**
 * Staff authentication is an opaque httpOnly cookie backed by a revocable StaffSession row.
 * The class keeps its historical name because the global APP_GUARD registration and imports use it.
 * Tenant, role and employee are reloaded from the database on every request, never read from the cookie.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<RequestWithSession>();
    const token = sessionTokenFromCookie(request.headers.cookie);
    if (!token) throw new UnauthorizedException("Нет активной сессии. Войдите.");

    const session = await resolveStaffSession(token);
    if (!session) throw new UnauthorizedException("Сессия недействительна или истекла. Войдите снова.");
    // A blocked company stops at once, not at the next sign-in. Samad's own staff keep the admin panel.
    if (session.user.tenant.status === BLOCKED_STATUS && !isPlatformAdmin(session.user.email)) {
      throw new UnauthorizedException(BLOCKED_MESSAGE);
    }

    request.user = {
      id: session.user.id,
      tenantId: session.user.tenantId,
      employeeId: session.user.employeeId,
      name: session.user.employee.fullName,
      email: session.user.email,
      role: session.user.role as Role,
      sessionId: session.id,
    };
    return true;
  }
}
