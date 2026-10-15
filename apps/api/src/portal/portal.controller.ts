import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req, UseGuards } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { Public } from "../auth/public.decorator";
import { PortalLoginDto } from "./portal.dto";
import { PortalGuard, type PortalBuyer } from "./portal.guard";
import { PortalService } from "./portal.service";

@Controller("portal")
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  login(@Body() body: PortalLoginDto) {
    return this.portal.login(body.phone);
  }

  @Public()
  @UseGuards(PortalGuard)
  @Get("me")
  me(@Req() request: { portal: PortalBuyer }) {
    return this.portal.me(request.portal.clientId);
  }

  // staff-only (global JWT guard)
  @Get("sessions")
  sessions() {
    return this.portal.sessions();
  }

  @Post("sessions/:clientId/close")
  @HttpCode(HttpStatus.OK)
  close(@Param("clientId") clientId: string, @CurrentUser() user: AuthUser) {
    return this.portal.closeSession(clientId, user.name);
  }
}
