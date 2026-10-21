import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { AccruePayrollDto } from "./payroll.dto";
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

  @Post(":id/pay")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("payroll", "edit")
  pay(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.payroll.pay(user.tenantId, id, user.name);
  }
}
