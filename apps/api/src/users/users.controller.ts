import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Ip, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { CreateUserDto, SetPasswordDto, UpdateUserDto } from "./create-user.dto";
import { UsersService } from "./users.service";

@Controller("users")
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermission("users", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.users.list(user.tenantId);
  }

  @Post()
  @RequirePermission("users", "create")
  create(@Body() body: CreateUserDto, @CurrentUser() user: AuthUser) {
    return this.users.create(user.tenantId, body, user.name);
  }

  @Patch(":id")
  @RequirePermission("users", "edit")
  update(@Param("id") id: string, @Body() body: UpdateUserDto, @CurrentUser() user: AuthUser) {
    return this.users.update(user.tenantId, id, body, user.name, user.id);
  }

  @Post(":id/password")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("users", "edit")
  setPassword(@Param("id") id: string, @Body() body: SetPasswordDto, @CurrentUser() user: AuthUser) {
    return this.users.setPassword(user.tenantId, id, body.password, user.name);
  }

  @Post(":id/invite")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("users", "create")
  invite(@Param("id") id: string, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.users.invite(user.tenantId, id, user.name, ip);
  }

  @Delete(":id")
  @RequirePermission("users", "edit")
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.users.remove(user.tenantId, id, user.name, user.id);
  }
}
