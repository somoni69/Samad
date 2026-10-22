import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { CreateUnitDto, ImportUnitsDto } from "./import-units.dto";
import { UnitsService } from "./units.service";

@Controller("units")
export class UnitsController {
  constructor(private readonly units: UnitsService) {}

  @Get()
  @RequirePermission(["projects", "chess"], "view")
  list(@CurrentUser() user: AuthUser) {
    return this.units.list(user.tenantId);
  }

  @Post()
  @RequirePermission("projects", "create")
  add(@Body() body: CreateUnitDto, @CurrentUser() user: AuthUser) {
    return this.units.add(user.tenantId, body, user.name);
  }

  @Post(":id/book")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("chess", "edit")
  book(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.units.book(user.tenantId, id);
  }

  @Post("import")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("projects", "create")
  importRows(@Body() body: ImportUnitsDto, @CurrentUser() user: AuthUser) {
    return this.units.importRows(user.tenantId, body);
  }
}
