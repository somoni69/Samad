import { Body, Controller, HttpCode, HttpException, HttpStatus, Ip, Post, Req } from "@nestjs/common";
import { IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import type { Request } from "express";
import { Public } from "../auth/public.decorator";
import { recordFailure, tooMany } from "../common/auth-throttle";
import { resolveStaffSession, sessionTokenFromCookie } from "../common/session";
import { recordError } from "./error-reports";

class ClientErrorDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  message!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  stack?: string;

  /** Page the screen broke on. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  url?: string;
}

const WINDOW_MS = 15 * 60 * 1000;
/** A broken screen reports once or twice; a loop or a prankster is cut off. */
const IP_LIMIT = 30;

/**
 * Screens report their own crashes here (error.tsx and the window error listener of the web app).
 * Public, because the login page and the buyer cabinet can break too; the limit per address and the field lengths
 * keep it from being used to fill the table.
 */
@Public()
@Controller("errors")
export class ErrorsController {
  @Post("client")
  @HttpCode(HttpStatus.ACCEPTED)
  async client(@Body() body: ClientErrorDto, @Ip() ip: string, @Req() request: Request) {
    const key = `errors:ip:${ip}`;
    if (await tooMany(key, IP_LIMIT)) throw new HttpException("Слишком много сообщений об ошибках", HttpStatus.TOO_MANY_REQUESTS);
    await recordFailure(key, WINDOW_MS);

    // Who was signed in, when somebody was: read from the session cookie, never from the body.
    const token = sessionTokenFromCookie(request.headers.cookie);
    const session = token ? await resolveStaffSession(token).catch(() => null) : null;
    const reference = await recordError({
      source: "web",
      message: body.message,
      stack: body.stack,
      path: body.url,
      tenantId: session?.user.tenantId,
      userEmail: session?.user.email,
      userAgent: request.headers["user-agent"],
    });
    return { reference };
  }
}
