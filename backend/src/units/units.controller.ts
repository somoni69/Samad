import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { BookUnitDto, CreateUnitDto, ImportUnitsDto, UpdateUnitDto } from "./import-units.dto";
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
  book(@Param("id") id: string, @Body() body: BookUnitDto, @CurrentUser() user: AuthUser) {
    return this.units.book(user.tenantId, id, body, user.name);
  }

  @Post(":id/release")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("chess", "edit")
  release(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.units.release(user.tenantId, id, user.name);
  }

  @Patch(":id")
  @RequirePermission("projects", "edit")
  update(@Param("id") id: string, @Body() body: UpdateUnitDto, @CurrentUser() user: AuthUser) {
    return this.units.update(user.tenantId, id, body, user.name);
  }

  @Delete(":id")
  @RequirePermission("projects", "edit")
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.units.remove(user.tenantId, id, user.name);
  }

  @Post("import")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("projects", "create")
  importRows(@Body() body: ImportUnitsDto, @CurrentUser() user: AuthUser) {
    return this.units.importRows(user.tenantId, body);
  }
}
