import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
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
  create(@Body() body: CreatePaymentDto) {
    return this.payments.create(body);
  }

  @Post(":id/liquidate")
  @HttpCode(HttpStatus.OK)
  liquidate(@Param("id") id: string, @Body() body: LiquidateDto) {
    return this.payments.liquidate(id, body.reason);
  }
}
