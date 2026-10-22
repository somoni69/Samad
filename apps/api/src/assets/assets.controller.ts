import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { AssetsService } from "./assets.service";
import { CreateAssetDto, UpdateAssetDto } from "./create-asset.dto";

@Controller("assets")
export class AssetsController {
  constructor(private readonly assets: AssetsService) {}

  @Get()
  @RequirePermission("assets", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.assets.list(user.tenantId);
  }

  @Post()
  @RequirePermission("assets", "create")
  create(@Body() body: CreateAssetDto, @CurrentUser() user: AuthUser) {
    return this.assets.create(user.tenantId, body, user.name);
  }

  @Patch(":id")
  @RequirePermission("assets", "edit")
  update(@Param("id") id: string, @Body() body: UpdateAssetDto, @CurrentUser() user: AuthUser) {
    return this.assets.update(user.tenantId, id, body, user.name);
  }

  @Delete(":id")
  @RequirePermission("assets", "edit")
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.assets.remove(user.tenantId, id, user.name);
  }
}
