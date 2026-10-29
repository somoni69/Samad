import { Body, Controller, Delete, Get, Headers, HttpCode, HttpStatus, Ip, Param, Post, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { clearSessionCookie, sessionTokenFromCookie, setSessionCookie } from "../common/session";
import { AuthService } from "./auth.service";
import { CurrentUser, type AuthUser } from "./auth-user";
import { InviteVerifyDto } from "./invite.dto";
import { ChangePasswordDto, LoginDto, OtpRequestDto, RegisterStartDto, VerifyCodeDto } from "./login.dto";
import { Public } from "./public.decorator";
import { RequirePermission } from "./require-permission.decorator";

interface CookieRequest {
  headers: { cookie?: string };
}

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post("register/start")
  @HttpCode(HttpStatus.OK)
  startRegistration(@Body() body: RegisterStartDto, @Ip() ip: string) {
    return this.auth.startRegistration(body, ip);
  }

  @Public()
  @Post("register/verify")
  @HttpCode(HttpStatus.OK)
  async verifyRegistration(
    @Body() body: VerifyCodeDto,
    @Ip() ip: string,
    @Headers("user-agent") userAgent: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.verifyRegistration(body.email, body.code, { ip, userAgent });
    setSessionCookie(response, result.token);
    return result.body;
  }

  @Public()
  @Post("register/resend")
  @HttpCode(HttpStatus.OK)
  resendRegistration(@Body() body: OtpRequestDto, @Ip() ip: string) {
    return this.auth.resendRegistrationCode(body.email, ip);
  }

  @Public()
  @Post("invite/verify")
  @HttpCode(HttpStatus.OK)
  async verifyInvite(
    @Body() body: InviteVerifyDto,
    @Ip() ip: string,
    @Headers("user-agent") userAgent: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.verifyInviteCode(body.email, body.code, body.password, { ip, userAgent });
    setSessionCookie(response, result.token);
    return result.body;
  }

  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: LoginDto,
    @Ip() ip: string,
    @Headers("user-agent") userAgent: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(body.email, body.password, { ip, userAgent });
    setSessionCookie(response, result.token);
    return result.body;
  }

  @Public()
  @Post("otp/request")
  @HttpCode(HttpStatus.OK)
  requestLoginCode(@Body() body: OtpRequestDto, @Ip() ip: string) {
    return this.auth.requestLoginCode(body.email, ip);
  }

  @Public()
  @Post("otp/verify")
  @HttpCode(HttpStatus.OK)
  async verifyLoginCode(
    @Body() body: VerifyCodeDto,
    @Ip() ip: string,
    @Headers("user-agent") userAgent: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.verifyLoginCode(body.email, body.code, { ip, userAgent });
    setSessionCookie(response, result.token);
    return result.body;
  }

  @Public()
  @Post("logout")
  @HttpCode(HttpStatus.OK)
  async logout(@Req() request: CookieRequest, @Res({ passthrough: true }) response: Response) {
    const token = sessionTokenFromCookie(request.headers.cookie);
    try {
      await this.auth.logout(token);
    } catch {
      // Sign-out is best-effort: the cookie is cleared even if the database row could not be touched.
    } finally {
      clearSessionCookie(response);
    }
    return { ok: true };
  }

  @Get("me")
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user);
  }

  @Get("sessions")
  listSessions(@CurrentUser() user: AuthUser) {
    return this.auth.listSessions(user);
  }

  /** The live sessions of the whole company: only for those who may see the staff list. */
  @Get("company/sessions")
  @RequirePermission("users", "view")
  listCompanySessions(@CurrentUser() user: AuthUser) {
    return this.auth.listCompanySessions(user);
  }

  /** Closes every other session of the signed-in person. */
  @Post("sessions/revoke-others")
  @HttpCode(HttpStatus.OK)
  revokeOtherSessions(@CurrentUser() user: AuthUser) {
    return this.auth.revokeOtherSessions(user);
  }

  @Delete("sessions/:id")
  @HttpCode(HttpStatus.OK)
  revokeSession(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.auth.revokeSession(user, id);
  }

  @Post("password")
  @HttpCode(HttpStatus.OK)
  changePassword(@Body() body: ChangePasswordDto, @CurrentUser() user: AuthUser) {
    return this.auth.changePassword(user, body.current, body.next);
  }
}
