import { CanActivate, ExecutionContext, Injectable, NotFoundException } from "@nestjs/common";
import type { AuthUser } from "../auth/auth-user";
import { isPlatformAdmin } from "../common/licence";

/**
 * The admin panel sees every company, so it opens only to Samad's own staff: a signed-in account whose email is listed
 * in PLATFORM_ADMINS. Anyone else gets the same answer as for an address that does not exist.
 */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const user = context.switchToHttp().getRequest<{ user?: AuthUser }>().user;
    if (!user || !isPlatformAdmin(user.email)) throw new NotFoundException();
    return true;
  }
}
