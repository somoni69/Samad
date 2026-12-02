import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import {
  AccrueHousingDto,
  CreateHousingRequestDto,
  PayHousingDto,
  UpdateHousingChargeDto,
  UpdateHousingRequestDto,
} from "./housing.dto";
import { HousingService } from "./housing.service";

@Controller("housing")
export class HousingController {
  constructor(private readonly housing: HousingService) {}

  @Get()
  @RequirePermission("housing", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.housing.list(user.tenantId);
  }

  @Post("accrue")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("housing", "create")
  accrue(@Body() body: AccrueHousingDto, @CurrentUser() user: AuthUser) {
    return this.housing.accrue(user.tenantId, body, user.name);
  }

  @Post("charges/:id/pay")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("housing", "edit")
  pay(@Param("id") id: string, @Body() body: PayHousingDto, @CurrentUser() user: AuthUser) {
    return this.housing.pay(user.tenantId, id, body, user.name);
  }

  @Patch("charges/:id")
  @RequirePermission("housing", "edit")
  updateCharge(@Param("id") id: string, @Body() body: UpdateHousingChargeDto, @CurrentUser() user: AuthUser) {
    return this.housing.updateCharge(user.tenantId, id, body, user.name);
  }

  @Delete("charges/:id")
  @RequirePermission("housing", "edit")
  removeCharge(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.housing.removeCharge(user.tenantId, id, user.name);
  }

  @Post("requests")
  @RequirePermission("housing", "create")
  addRequest(@Body() body: CreateHousingRequestDto, @CurrentUser() user: AuthUser) {
    return this.housing.addRequest(user.tenantId, body, user.name);
  }

  @Post("requests/:id/close")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("housing", "edit")
  closeRequest(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.housing.closeRequest(user.tenantId, id, user.name);
  }

  @Patch("requests/:id")
  @RequirePermission("housing", "edit")
  updateRequest(@Param("id") id: string, @Body() body: UpdateHousingRequestDto, @CurrentUser() user: AuthUser) {
    return this.housing.updateRequest(user.tenantId, id, body, user.name);
  }

  @Delete("requests/:id")
  @RequirePermission("housing", "edit")
  removeRequest(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.housing.removeRequest(user.tenantId, id, user.name);
  }
}
