import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { adminTokenFromCookie, verifyAdminToken } from "./admin-auth";

export interface AdminRequest {
  headers: { cookie?: string };
  adminEmail?: string;
}

/**
 * The admin panel sees every company, so it opens only with the admin cookie issued by POST /admin/auth/login.
 * A customer's staff session is not enough: the admin routes are @Public for the staff guard and checked here instead.
 */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AdminRequest>();
    const email = verifyAdminToken(adminTokenFromCookie(request.headers.cookie));
    if (!email) throw new UnauthorizedException("Войдите как администратор Samad");
    request.adminEmail = email;
    return true;
  }
}
