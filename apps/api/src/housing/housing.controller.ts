import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { AccrueHousingDto, CreateHousingRequestDto, PayHousingDto } from "./housing.dto";
import { HousingService } from "./housing.service";

@Controller("housing")
export class HousingController {
  constructor(private readonly housing: HousingService) {}

  @Get()
  list() {
    return this.housing.list();
  }

  @Post("accrue")
  @HttpCode(HttpStatus.OK)
  accrue(@Body() body: AccrueHousingDto, @CurrentUser() user: AuthUser) {
    return this.housing.accrue(body, user.name);
  }

  @Post("charges/:id/pay")
  @HttpCode(HttpStatus.OK)
  pay(@Param("id") id: string, @Body() body: PayHousingDto, @CurrentUser() user: AuthUser) {
    return this.housing.pay(id, body, user.name);
  }

  @Post("requests")
  addRequest(@Body() body: CreateHousingRequestDto) {
    return this.housing.addRequest(body);
  }

  @Post("requests/:id/close")
  @HttpCode(HttpStatus.OK)
  closeRequest(@Param("id") id: string) {
    return this.housing.closeRequest(id);
  }
}
