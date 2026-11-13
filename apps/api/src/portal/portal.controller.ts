import { Body, Controller, Get, HttpCode, HttpException, HttpStatus, Ip, Param, Post, Req, UseGuards } from "@nestjs/common";
import { phoneDigits } from "@wedom/shared";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { Public } from "../auth/public.decorator";
import { RequirePermission } from "../auth/require-permission.decorator";
import { clearAttempts, recordFailure as recordPhoneFailure, tooMany } from "../common/auth-throttle";
import { clearFailures, recordFailure, throttled } from "../common/login-throttle";
import { PortalLoginDto } from "./portal.dto";
import { PortalGuard, type PortalBuyer } from "./portal.guard";
import { PortalService } from "./portal.service";

/** Wrong codes per phone per window, from any address. Twenty tries against a million codes is no way in. */
const PORTAL_PHONE_LIMIT = 20;
const PORTAL_WINDOW_MS = 15 * 60 * 1000;

@Controller("portal")
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  /**
   * A live buyer signs in with the phone and the code issued by the office. The demo tenant keeps the old
   * phone-only sandbox. The throttle still holds the digits only, so formatting cannot buy fresh attempts.
   */
  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: PortalLoginDto, @Ip() ip: string) {
    const key = `portal:${ip}:${phoneDigits(body.phone)}`;
    // The access code is six digits and does not expire, so the per-address counter alone is not enough: a script
    // that changes addresses would walk all codes. This one counts wrong codes per phone, in the database.
    const phoneKey = `portal:phone:${phoneDigits(body.phone)}`;
    if (throttled(key) || (await tooMany(phoneKey, PORTAL_PHONE_LIMIT))) {
      throw new HttpException("Слишком много попыток входа. Повторите через 15 минут.", HttpStatus.TOO_MANY_REQUESTS);
    }
    try {
      const result = await this.portal.login(body.phone, body.code);
      clearFailures(key);
      await clearAttempts(phoneKey);
      return result;
    } catch (error) {
      recordFailure(key);
      await recordPhoneFailure(phoneKey, PORTAL_WINDOW_MS);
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
  @RequirePermission("client-portal", "view")
  sessions(@CurrentUser() user: AuthUser) {
    return this.portal.sessions(user.tenantId);
  }

  @Post("clients/:clientId/access")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("client-portal", "edit")
  issueAccess(@Param("clientId") clientId: string, @CurrentUser() user: AuthUser) {
    return this.portal.issueAccess(user.tenantId, clientId, user.name);
  }

  @Post("sessions/:clientId/close")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("client-portal", "edit")
  close(@Param("clientId") clientId: string, @CurrentUser() user: AuthUser) {
    return this.portal.closeSession(user.tenantId, clientId, user.name);
  }
}
