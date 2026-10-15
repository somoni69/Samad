import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { LiquidateDto } from "../common/liquidate.dto";
import { CashService } from "./cash.service";

@Controller("cash")
export class CashController {
  constructor(private readonly cash: CashService) {}

  @Get()
  list() {
    return this.cash.list();
  }

  @Post(":id/liquidate")
  @HttpCode(HttpStatus.OK)
  liquidate(@Param("id") id: string, @Body() body: LiquidateDto) {
    return this.cash.liquidate(id, body.reason);
  }
}
