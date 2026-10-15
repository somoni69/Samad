import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { LiquidateDto } from "../common/liquidate.dto";
import { CreateAccountDto, CreateCategoryDto, CreateRateDto, PostCashDto } from "./cash.dto";
import { CashService } from "./cash.service";

@Controller("cash")
export class CashController {
  constructor(private readonly cash: CashService) {}

  @Get()
  list() {
    return this.cash.list();
  }

  @Post()
  post(@Body() body: PostCashDto, @CurrentUser() user: AuthUser) {
    return this.cash.post(body, user.name);
  }

  @Post("rates")
  addRate(@Body() body: CreateRateDto, @CurrentUser() user: AuthUser) {
    return this.cash.addRate(body, user.name, user.email);
  }

  @Post("accounts")
  addAccount(@Body() body: CreateAccountDto) {
    return this.cash.addAccount(body);
  }

  @Post("categories")
  addCategory(@Body() body: CreateCategoryDto) {
    return this.cash.addCategory(body);
  }

  @Post(":id/liquidate")
  @HttpCode(HttpStatus.OK)
  liquidate(@Param("id") id: string, @Body() body: LiquidateDto, @CurrentUser() user: AuthUser) {
    return this.cash.liquidate(id, body.reason, user.name);
  }
}
