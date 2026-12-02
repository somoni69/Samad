import { Body, Controller, Delete, Get, Headers, HttpCode, HttpStatus, Ip, Param, Post, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { clearSessionCookie, sessionTokenFromCookie, setSessionCookie } from "../common/session";
import { AuthService } from "./auth.service";
import { CurrentUser, type AuthUser } from "./auth-user";
import { ChangePasswordDto, PasswordLoginDto, RegisterStartDto, RegisterVerifyDto, SmsRequestDto, SmsVerifyDto } from "./login.dto";
import { Public } from "./public.decorator";
import { RequirePermission } from "./require-permission.decorator";

interface CookieRequest {
  headers: { cookie?: string };
}

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Closed unless SELF_REGISTRATION=open: the director's phone confirms the new company by SMS. */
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
    @Body() body: RegisterVerifyDto,
    @Ip() ip: string,
    @Headers("user-agent") userAgent: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.verifyRegistration(body.email, body.code, { ip, userAgent });
    setSessionCookie(response, result.token);
    return result.body;
  }

  /** Login (e-mail or phone) and password: the way in while the SMS gateway is not connected. */
  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: PasswordLoginDto,
    @Ip() ip: string,
    @Headers("user-agent") userAgent: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.passwordLogin(body.login, body.password, { ip, userAgent });
    setSessionCookie(response, result.token);
    return result.body;
  }

  /** Step one of the staff sign-in: a code by SMS to the phone of an active employee. */
  @Public()
  @Post("sms/request")
  @HttpCode(HttpStatus.OK)
  requestSmsCode(@Body() body: SmsRequestDto, @Ip() ip: string) {
    return this.auth.requestSmsCode(body.phone, ip);
  }

  /** Step two: the code opens the session cookie. */
  @Public()
  @Post("sms/verify")
  @HttpCode(HttpStatus.OK)
  async verifySmsCode(
    @Body() body: SmsVerifyDto,
    @Ip() ip: string,
    @Headers("user-agent") userAgent: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.verifySmsCode(body.phone, body.code, { ip, userAgent });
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

  @Post("password")
  @HttpCode(HttpStatus.OK)
  changePassword(@Body() body: ChangePasswordDto, @CurrentUser() user: AuthUser) {
    return this.auth.changePassword(user, body.current, body.next);
  }

  @Delete("sessions/:id")
  @HttpCode(HttpStatus.OK)
  revokeSession(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.auth.revokeSession(user, id);
  }
}
