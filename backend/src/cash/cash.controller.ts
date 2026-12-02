import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { LiquidateDto } from "../common/liquidate.dto";
import {
  CreateAccountDto,
  CreateCategoryDto,
  CreateRateDto,
  PostCashDto,
  UpdateAccountDto,
  UpdateCashDto,
  UpdateCategoryDto,
  UpdateRateDto,
} from "./cash.dto";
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

  @Patch("rates/:id")
  @RequirePermission("exchangerates", "edit")
  updateRate(@Param("id") id: string, @Body() body: UpdateRateDto, @CurrentUser() user: AuthUser) {
    return this.cash.updateRate(user.tenantId, id, body, user.name);
  }

  @Delete("rates/:id")
  @RequirePermission("exchangerates", "edit")
  removeRate(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.cash.removeRate(user.tenantId, id, user.name);
  }

  @Post("accounts")
  @RequirePermission("accounts", "create")
  addAccount(@Body() body: CreateAccountDto, @CurrentUser() user: AuthUser) {
    return this.cash.addAccount(user.tenantId, body, user.name);
  }

  @Patch("accounts/:id")
  @RequirePermission("accounts", "edit")
  updateAccount(@Param("id") id: string, @Body() body: UpdateAccountDto, @CurrentUser() user: AuthUser) {
    return this.cash.updateAccount(user.tenantId, id, body, user.name);
  }

  @Delete("accounts/:id")
  @RequirePermission("accounts", "edit")
  removeAccount(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.cash.removeAccount(user.tenantId, id, user.name);
  }

  @Post("categories")
  @RequirePermission("categories", "create")
  addCategory(@Body() body: CreateCategoryDto, @CurrentUser() user: AuthUser) {
    return this.cash.addCategory(user.tenantId, body, user.name);
  }

  @Patch("categories/:id")
  @RequirePermission("categories", "edit")
  updateCategory(@Param("id") id: string, @Body() body: UpdateCategoryDto, @CurrentUser() user: AuthUser) {
    return this.cash.updateCategory(user.tenantId, id, body, user.name);
  }

  @Delete("categories/:id")
  @RequirePermission("categories", "edit")
  removeCategory(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.cash.removeCategory(user.tenantId, id, user.name);
  }

  @Patch(":id")
  @RequirePermission("cashbox", "edit")
  updateOrder(@Param("id") id: string, @Body() body: UpdateCashDto, @CurrentUser() user: AuthUser) {
    return this.cash.updateOrder(user.tenantId, id, body, user.name);
  }

  @Post(":id/liquidate")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("cashbox", "liquidate")
  liquidate(@Param("id") id: string, @Body() body: LiquidateDto, @CurrentUser() user: AuthUser) {
    return this.cash.liquidate(user.tenantId, id, body.reason, user.name);
  }
}
