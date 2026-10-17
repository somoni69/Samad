import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { LiquidateDto } from "../common/liquidate.dto";
import { CreateAccountDto, CreateCategoryDto, CreateRateDto, PostCashDto } from "./cash.dto";
import { CashService } from "./cash.service";

@Controller("cash")
export class CashController {
  constructor(private readonly cash: CashService) {}

  @Get()
  @RequirePermission("cashbox", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.cash.list(user.tenantId);
  }

  @Post()
  @RequirePermission("cashbox", "create")
  post(@Body() body: PostCashDto, @CurrentUser() user: AuthUser) {
    return this.cash.post(user.tenantId, body, user.name);
  }

  @Post("rates")
  @RequirePermission("exchangerates", "create")
  addRate(@Body() body: CreateRateDto, @CurrentUser() user: AuthUser) {
    return this.cash.addRate(user.tenantId, body, user.name, user.email);
  }

  @Post("accounts")
  @RequirePermission("accounts", "create")
  addAccount(@Body() body: CreateAccountDto, @CurrentUser() user: AuthUser) {
    return this.cash.addAccount(user.tenantId, body);
  }

  @Post("categories")
  @RequirePermission("categories", "create")
  addCategory(@Body() body: CreateCategoryDto, @CurrentUser() user: AuthUser) {
    return this.cash.addCategory(user.tenantId, body);
  }

  @Post(":id/liquidate")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("cashbox", "liquidate")
  liquidate(@Param("id") id: string, @Body() body: LiquidateDto, @CurrentUser() user: AuthUser) {
    return this.cash.liquidate(user.tenantId, id, body.reason, user.name);
  }
}
