import { Body, Controller, HttpCode, HttpException, HttpStatus, Ip, Module, Post, Req } from "@nestjs/common";
import { IsEmail, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from "class-validator";
import type { Request } from "express";
import { prisma } from "@wedom/db";
import { Public } from "../auth/public.decorator";
import { recordFailure, tooMany } from "../common/auth-throttle";
import { newId } from "../common/ids";
import { notifyManagers } from "./notify-managers";

class ContactRequestDto {
  @IsString()
  @MinLength(2, { message: "Укажите имя" })
  @MaxLength(120)
  name!: string;

  @IsString()
  @MinLength(5, { message: "Укажите телефон" })
  @MaxLength(40)
  phone!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  company?: string;

  @IsOptional()
  @ValidateIf((dto: ContactRequestDto) => Boolean(dto.email?.trim()))
  @IsEmail({}, { message: "Почта указана с ошибкой" })
  @MaxLength(200)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;

  /** Page the form was sent from. */
  @IsOptional()
  @IsString()
  @MaxLength(300)
  source?: string;

  /** Hidden from people; a bot that fills every field fills this one too. */
  @IsOptional()
  @IsString()
  @MaxLength(300)
  website?: string;
}

const HOUR_MS = 60 * 60 * 1000;
/** A real customer sends one request, maybe two; an office behind one address may send a few. */
const IP_LIMIT = 5;
const PHONE_LIMIT = 3;

const digits = (value: string) => value.replace(/\D/g, "");

/**
 * «Связаться с менеджером»: the only way in for a new company while self-registration is closed. Public, limited per
 * address and per phone; the request is saved first, then the managers are told (see notify-managers.ts).
 */
@Public()
@Controller("contact-requests")
export class ContactController {
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() body: ContactRequestDto, @Ip() ip: string, @Req() request: Request) {
    const phone = body.phone.trim();
    const phoneDigits = digits(phone);
    if (phoneDigits.length < 9 || phoneDigits.length > 15) {
      throw new HttpException({ statusCode: 400, message: "Телефон указан с ошибкой: нужно от 9 до 15 цифр" }, HttpStatus.BAD_REQUEST);
    }
    const ipKey = `contact:ip:${ip}`;
    const phoneKey = `contact:phone:${phoneDigits.slice(-9)}`;
    if ((await tooMany(ipKey, IP_LIMIT)) || (await tooMany(phoneKey, PHONE_LIMIT))) {
      throw new HttpException("Заявка уже отправлена. Менеджер свяжется с вами; повторить можно через час.", HttpStatus.TOO_MANY_REQUESTS);
    }
    await recordFailure(ipKey, HOUR_MS);
    await recordFailure(phoneKey, HOUR_MS);

    // A filled trap field gets the same answer as a real request and is not stored: the bot learns nothing.
    if (body.website?.trim()) return { ok: true as const };

    const source = (body.source ?? "").split(/[?#]/)[0].slice(0, 300);
    const row = await prisma.contactRequest.create({
      data: {
        id: newId("req"),
        name: body.name.trim(),
        phone,
        company: body.company?.trim() ?? "",
        email: body.email?.trim().toLowerCase() ?? "",
        comment: body.comment?.trim() ?? "",
        source,
        ip: ip.slice(0, 64),
        userAgent: String(request.headers["user-agent"] ?? "").slice(0, 300),
      },
    });
    await notifyManagers(row).catch(() => undefined);
    return { ok: true as const };
  }
}

@Module({ controllers: [ContactController] })
export class ContactModule {}
