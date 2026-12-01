import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { adminTokenFromCookie, verifyAdminToken, type AdminIdentity } from "./admin-auth";

export interface AdminRequest {
  headers: { cookie?: string };
  adminEmail?: string;
  admin?: AdminIdentity;
}

/**
 * The admin panel sees every company, so it opens only with the admin cookie issued by POST /admin/auth/login.
 * A customer's staff session is not enough: the admin routes are @Public for the staff guard and checked here instead.
 */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AdminRequest>();
    const admin = await verifyAdminToken(adminTokenFromCookie(request.headers.cookie));
    if (!admin) throw new UnauthorizedException("Войдите как администратор Samad");
    request.admin = admin;
    request.adminEmail = admin.email;
    return true;
  }
}

/** Companies, licences, failures and the journal: full administrators only, not a manager. */
@Injectable()
export class PlatformFullAdminGuard extends PlatformAdminGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    await super.canActivate(context);
    if (context.switchToHttp().getRequest<AdminRequest>().admin?.role !== "admin") {
      throw new ForbiddenException("Раздел доступен администратору Samad; менеджер работает с заявками");
    }
    return true;
  }
}

/** Administrator accounts are managed by the owner only: the account of the server environment (ADMIN_EMAIL). */
@Injectable()
export class PlatformOwnerGuard extends PlatformAdminGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    await super.canActivate(context);
    if (!context.switchToHttp().getRequest<AdminRequest>().admin?.owner) {
      throw new ForbiddenException("Администраторами управляет только владелец");
    }
    return true;
  }
}
