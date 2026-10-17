import { Body, Controller, Get, HttpCode, HttpException, HttpStatus, Ip, Param, Post, Req, UseGuards } from "@nestjs/common";
import { phoneDigits } from "@wedom/shared";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { Public } from "../auth/public.decorator";
import { clearFailures, recordFailure, throttled } from "../common/login-throttle";
import { PortalLoginDto } from "./portal.dto";
import { PortalGuard, type PortalBuyer } from "./portal.guard";
import { PortalService } from "./portal.service";

@Controller("portal")
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  /**
   * There is no SMS gateway, so the phone number is the only credential: the throttle is what stops somebody from
   * walking the buyer list. The key holds digits only, so formatting cannot be used to get fresh attempts.
   */
  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: PortalLoginDto, @Ip() ip: string) {
    const key = `portal:${ip}:${phoneDigits(body.phone)}`;
    if (throttled(key)) throw new HttpException("Слишком много попыток входа. Повторите через 15 минут.", HttpStatus.TOO_MANY_REQUESTS);
    try {
      const result = await this.portal.login(body.phone);
      clearFailures(key);
      return result;
    } catch (error) {
      recordFailure(key);
      throw error;
    }
  }

  @Public()
  @UseGuards(PortalGuard)
  @Get("me")
  me(@Req() request: { portal: PortalBuyer }) {
    return this.portal.me(request.portal.clientId);
  }

  // staff-only (global JWT guard)
  @Get("sessions")
  sessions(@CurrentUser() user: AuthUser) {
    return this.portal.sessions(user.tenantId);
  }

  @Post("sessions/:clientId/close")
  @HttpCode(HttpStatus.OK)
  close(@Param("clientId") clientId: string, @CurrentUser() user: AuthUser) {
    return this.portal.closeSession(user.tenantId, clientId, user.name);
  }
}
