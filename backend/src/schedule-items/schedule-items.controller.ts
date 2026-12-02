import { Controller, Get } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { ScheduleItemsService } from "./schedule-items.service";

@Controller("schedule-items")
export class ScheduleItemsController {
  constructor(private readonly service: ScheduleItemsService) {}

  @Get()
  @RequirePermission(["contracts", "schedule"], "view")
  list(@CurrentUser() user: AuthUser) {
    return this.service.list(user.tenantId);
  }
}
