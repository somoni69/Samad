import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { LiquidateDto } from "../common/liquidate.dto";
import { CreatePaymentDto } from "./create-payment.dto";
import { PaymentsService } from "./payments.service";

@Controller("payments")
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  @RequirePermission("income", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.payments.list(user.tenantId);
  }

  @Post()
  @RequirePermission("income", "create")
  create(@Body() body: CreatePaymentDto, @CurrentUser() user: AuthUser) {
    return this.payments.create(user.tenantId, body, user.name);
  }

  @Post(":id/liquidate")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("income", "liquidate")
  liquidate(@Param("id") id: string, @Body() body: LiquidateDto, @CurrentUser() user: AuthUser) {
    return this.payments.liquidate(user.tenantId, id, body.reason, user.name);
  }
}
