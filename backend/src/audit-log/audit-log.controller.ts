import { Controller, Get } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { AuditLogService } from "./audit-log.service";

@Controller("audit-log")
export class AuditLogController {
  constructor(private readonly service: AuditLogService) {}

  @Get()
  // Rights of «Аналитика», but the journal itself is a system screen: it stays open without the finance package.
  @RequirePermission("reports", "view", { licence: "audit" })
  list(@CurrentUser() user: AuthUser) {
    return this.service.list(user.tenantId);
  }
}
