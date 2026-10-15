import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { LiquidateDto } from "../common/liquidate.dto";
import { CreatePaymentDto } from "./create-payment.dto";
import { PaymentsService } from "./payments.service";

@Controller("payments")
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  list() {
    return this.payments.list();
  }

  @Post()
  create(@Body() body: CreatePaymentDto, @CurrentUser() user: AuthUser) {
    return this.payments.create(body, user.name);
  }

  @Post(":id/liquidate")
  @HttpCode(HttpStatus.OK)
  liquidate(@Param("id") id: string, @Body() body: LiquidateDto, @CurrentUser() user: AuthUser) {
    return this.payments.liquidate(id, body.reason, user.name);
  }
}
