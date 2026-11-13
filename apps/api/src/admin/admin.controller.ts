import { Body, Controller, ForbiddenException, Get, HttpCode, HttpException, HttpStatus, Ip, Param, Patch, Post, Req, Res, UnauthorizedException, UseGuards } from "@nestjs/common";
import { IsNotEmpty, IsString } from "class-validator";
import type { Response } from "express";
import { Public } from "../auth/public.decorator";
import { clearAttempts, recordFailure, tooMany } from "../common/auth-throttle";
import { verifyPassword } from "../common/password";
import { adminAccount, clearAdminCookie, issueAdminToken, setAdminCookie } from "./admin-auth";
import { UpdateLicenceDto } from "./admin.dto";
import { PlatformAdminGuard, type AdminRequest } from "./admin.guard";
import { AdminService } from "./admin.service";

class AdminLoginDto {
  @IsString()
  @IsNotEmpty()
  email!: string;

  @IsString()
  @IsNotEmpty()
  password!: string;
}

const WINDOW_MS = 15 * 60 * 1000;
/** Wrong admin passwords per address and in total per window. The admin is one person: the limits are tight. */
const IP_LIMIT = 5;
const ACCOUNT_LIMIT = 20;
const WRONG = "Неверная почта или пароль";

/**
 * Samad's admin panel: every customer company, its packages, seats, status and prices.
 * @Public: the staff session guard does not apply here; the admin cookie is checked by PlatformAdminGuard.
 */
@Public()
@Controller("admin")
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Post("auth/login")
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: AdminLoginDto, @Ip() ip: string, @Res({ passthrough: true }) response: Response) {
    const account = adminAccount();
    if (!account) throw new ForbiddenException("Вход администратора не настроен на этом сервере");
    const ipKey = `admin:ip:${ip}`;
    const accountKey = "admin:account";
    if ((await tooMany(ipKey, IP_LIMIT)) || (await tooMany(accountKey, ACCOUNT_LIMIT))) {
      throw new HttpException("Слишком много попыток. Повторите через 15 минут.", HttpStatus.TOO_MANY_REQUESTS);
    }
    const email = body.email.trim().toLowerCase();
    // The hash is checked even for a wrong address, so the answer takes the same time either way.
    const passwordOk = verifyPassword(body.password, account.passwordHash);
    if (email !== account.email || !passwordOk) {
      await recordFailure(ipKey, WINDOW_MS);
      await recordFailure(accountKey, WINDOW_MS);
      throw new UnauthorizedException(WRONG);
    }
    await clearAttempts(ipKey);
    await clearAttempts(accountKey);
    setAdminCookie(response, issueAdminToken(account));
    return { ok: true, email: account.email };
  }

  @Post("auth/logout")
  @HttpCode(HttpStatus.OK)
  logout(@Res({ passthrough: true }) response: Response) {
    clearAdminCookie(response);
    return { ok: true };
  }

  @Get("auth/me")
  @UseGuards(PlatformAdminGuard)
  me(@Req() request: AdminRequest) {
    return { email: request.adminEmail };
  }

  @Get("tenants")
  @UseGuards(PlatformAdminGuard)
  list() {
    return this.admin.list();
  }

  @Patch("tenants/:id")
  @UseGuards(PlatformAdminGuard)
  update(@Param("id") id: string, @Body() body: UpdateLicenceDto, @Req() request: AdminRequest) {
    return this.admin.update(id, body, request.adminEmail ?? "admin");
  }
}
