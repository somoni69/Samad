import { BadRequestException, CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import type { PermissionAction } from "@wedom/shared";
import type { AuthUser } from "../auth/auth-user";
import { may } from "../common/permissions";

/** kind -> the module whose data the record holds, and the right a write needs. Reading needs that module's view. */
const KINDS: Record<string, { module: string; write: PermissionAction; writeRoles?: string[] }> = {
  permissions: { module: "users", write: "edit" },
  online_payment: { module: "income", write: "edit" },
  campaign: { module: "leads", write: "create" },
  link: { module: "leads", write: "create" },
  task_meta: { module: "today", write: "edit" },
  client_scan: { module: "clients", write: "create" },
  // Facade polygons of the clickable facade: everyone who sees the chessboard reads them, only a director edits.
  twin_mapping: { module: "chess", write: "edit", writeRoles: ["director"] },
};

/** The kind is a route parameter, so the right is resolved per request against the saved role matrix. */
@Injectable()
export class RecordPermissionGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ method: string; params: { kind?: string }; user?: AuthUser }>();
    const user = request.user;
    if (!user) throw new UnauthorizedException("Сначала войдите в систему");
    const rule = KINDS[request.params.kind ?? ""];
    if (!rule) throw new BadRequestException("Неизвестный тип записи");
    const action: PermissionAction = request.method === "GET" ? "view" : rule.write;
    if (action !== "view" && rule.writeRoles && !rule.writeRoles.includes(user.role)) throw new ForbiddenException("Только директор может менять разметку");
    if (!(await may(user.tenantId, user.role, rule.module, action))) {
      throw new ForbiddenException("Недостаточно прав для этого действия");
    }
    return true;
  }
}
