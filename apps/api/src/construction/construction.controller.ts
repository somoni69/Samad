import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { ConstructionService } from "./construction.service";
import { ProgressDto } from "./progress.dto";

@Controller("construction")
export class ConstructionController {
  constructor(private readonly service: ConstructionService) {}

  @Get()
  @RequirePermission("schedule", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.service.list(user.tenantId);
  }

  @Post(":id/progress")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("schedule", "edit")
  setProgress(@Param("id") id: string, @Body() body: ProgressDto, @CurrentUser() user: AuthUser) {
    return this.service.setProgress(user.tenantId, id, body.progressPct, user.name);
  }
}
