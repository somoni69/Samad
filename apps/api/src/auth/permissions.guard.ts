import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { moduleLicensed, permissionCell } from "@wedom/shared";
import type { AuthUser } from "./auth-user";
import { loadLicence, packageTitle } from "../common/licence";
import { loadMatrix } from "../common/permissions";
import { PERMISSION_KEY, type RequiredPermission } from "./require-permission.decorator";

/**
 * Enforces the saved role matrix on the server: hiding a button in the UI is not access control.
 * Routes without @RequirePermission only need a live staff session (the global JwtAuthGuard).
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<RequiredPermission[] | undefined>(PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;

    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    const user = request.user;
    if (!user) throw new UnauthorizedException("Sign in first");
    const [matrix, licence] = await Promise.all([loadMatrix(user.tenantId), loadLicence(user.tenantId)]);
    // The licence is checked before the role: a package the company has not bought is closed for every role.
    const licensed = required.filter(({ module, licence: owner }) => moduleLicensed(licence, owner ?? module));
    if (licensed.length === 0) {
      const first = required[0];
      throw new ForbiddenException(`Пакет «${packageTitle(first.licence ?? first.module)}» не подключён в лицензии компании`);
    }
    if (!licensed.some(({ module, action }) => permissionCell(matrix, user.role, module, action))) {
      throw new ForbiddenException("Недостаточно прав для этого действия");
    }
    return true;
  }
}
