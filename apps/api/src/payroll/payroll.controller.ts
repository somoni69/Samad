import { Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { PayrollService } from "./payroll.service";

@Controller("payroll")
export class PayrollController {
  constructor(private readonly payroll: PayrollService) {}

  @Get()
  list() {
    return this.payroll.list();
  }

  @Post(":id/pay")
  @HttpCode(HttpStatus.OK)
  pay(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.payroll.pay(id, user.name);
  }
}
