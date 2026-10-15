import { Body, Controller, Get, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { AuthService, publicProfile } from "./auth.service";
import { CurrentUser, type AuthUser } from "./auth-user";
import { LoginDto } from "./login.dto";
import { Public } from "./public.decorator";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  login(@Body() body: LoginDto) {
    return this.auth.login(body.email);
  }

  @Get("me")
  me(@CurrentUser() user: AuthUser) {
    return publicProfile(user);
  }
}
