import { Body, Controller, Get, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { AssetsService } from "./assets.service";
import { CreateAssetDto } from "./create-asset.dto";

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
}
