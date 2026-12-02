import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { CreateWorkDto, MoveWorkDto, UpdateWorkDto } from "./construction.dto";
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

  @Post()
  @RequirePermission("schedule", "create")
  add(@Body() body: CreateWorkDto, @CurrentUser() user: AuthUser) {
    return this.service.add(user.tenantId, body, user.name);
  }

  @Patch(":id")
  @RequirePermission("schedule", "edit")
  update(@Param("id") id: string, @Body() body: UpdateWorkDto, @CurrentUser() user: AuthUser) {
    return this.service.update(user.tenantId, id, body, user.name);
  }

  @Delete(":id")
  @RequirePermission("schedule", "edit")
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.service.remove(user.tenantId, id, user.name);
  }

  @Post("blocks/:id/typical")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("schedule", "create")
  addTypical(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.service.addTypical(user.tenantId, id, user.name);
  }

  @Post(":id/move")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("schedule", "edit")
  move(@Param("id") id: string, @Body() body: MoveWorkDto, @CurrentUser() user: AuthUser) {
    return this.service.move(user.tenantId, id, body.deltaDays, user.name);
  }

  @Post(":id/progress")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("schedule", "edit")
  setProgress(@Param("id") id: string, @Body() body: ProgressDto, @CurrentUser() user: AuthUser) {
    return this.service.setProgress(user.tenantId, id, body.progressPct, user.name);
  }
}
