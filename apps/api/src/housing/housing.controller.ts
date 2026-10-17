import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { AccrueHousingDto, CreateHousingRequestDto, PayHousingDto } from "./housing.dto";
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

  @Post("requests")
  @RequirePermission("housing", "create")
  addRequest(@Body() body: CreateHousingRequestDto, @CurrentUser() user: AuthUser) {
    return this.housing.addRequest(user.tenantId, body);
  }

  @Post("requests/:id/close")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("housing", "edit")
  closeRequest(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.housing.closeRequest(user.tenantId, id);
  }
}
