import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { AccruePayrollDto, AdjustPayrollDto, PayPayrollDto } from "./payroll.dto";
import { PayrollService } from "./payroll.service";

@Controller("payroll")
export class PayrollController {
  constructor(private readonly payroll: PayrollService) {}

  @Get()
  @RequirePermission("payroll", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.payroll.list(user.tenantId);
  }

  @Post("accrue")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("payroll", "create")
  accrue(@Body() body: AccruePayrollDto, @CurrentUser() user: AuthUser) {
    return this.payroll.accrue(user.tenantId, body, user.name);
  }

  @Patch(":id")
  @RequirePermission("payroll", "edit")
  adjust(@Param("id") id: string, @Body() body: AdjustPayrollDto, @CurrentUser() user: AuthUser) {
    return this.payroll.adjust(user.tenantId, id, body, user.name);
  }

  @Post(":id/pay")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("payroll", "edit")
  pay(@Param("id") id: string, @Body() body: PayPayrollDto, @CurrentUser() user: AuthUser) {
    return this.payroll.pay(user.tenantId, id, body, user.name);
  }

  @Delete(":id")
  @RequirePermission("payroll", "edit")
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.payroll.remove(user.tenantId, id, user.name);
  }
}
