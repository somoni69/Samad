import { Body, Controller, Get, HttpCode, HttpException, HttpStatus, Ip, Post } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { CurrentUser, type AuthUser } from "./auth-user";
import { ChangePasswordDto, LoginDto } from "./login.dto";
import { Public } from "./public.decorator";
import { clearFailures, recordFailure, throttled } from "../common/login-throttle";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: LoginDto, @Ip() ip: string) {
    const key = `staff:${ip}:${body.email.trim().toLowerCase()}`;
    if (throttled(key)) throw new HttpException("Слишком много попыток входа. Повторите через 15 минут.", HttpStatus.TOO_MANY_REQUESTS);
    try {
      const result = await this.auth.login(body.email, body.password);
      clearFailures(key);
      return result;
    } catch (error) {
      recordFailure(key);
      throw error;
    }
  }

  @Get("me")
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user);
  }

  @Post("password")
  @HttpCode(HttpStatus.OK)
  changePassword(@Body() body: ChangePasswordDto, @CurrentUser() user: AuthUser) {
    return this.auth.changePassword(user, body.current, body.next);
  }
}
