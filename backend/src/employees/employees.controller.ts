import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { CreateEmployeeDto, UpdateEmployeeDto } from "./create-employee.dto";
import { EmployeesService } from "./employees.service";

@Controller("employees")
export class EmployeesController {
  constructor(private readonly service: EmployeesService) {}

  @Get()
  @RequirePermission("employees", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.service.list(user.tenantId);
  }

  @Post()
  @RequirePermission("employees", "create")
  create(@Body() body: CreateEmployeeDto, @CurrentUser() user: AuthUser) {
    return this.service.create(user.tenantId, body, user.name);
  }

  @Patch(":id")
  @RequirePermission("employees", "edit")
  update(@Param("id") id: string, @Body() body: UpdateEmployeeDto, @CurrentUser() user: AuthUser) {
    return this.service.update(user.tenantId, id, body, user.name);
  }

  @Delete(":id")
  @RequirePermission("employees", "edit")
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.service.remove(user.tenantId, id, user.name);
  }
}
