import { Transform } from "class-transformer";
import { IsEmail, IsNotEmpty, IsString, MinLength } from "class-validator";
import { MIN_PASSWORD } from "@wedom/shared";

function trimString(value: unknown): unknown {
  return typeof value === "string" ? value.trim() : value;
}

function normalizeEmail(value: unknown): unknown {
  return typeof value === "string" ? value.trim().toLowerCase() : value;
}

function normalizeCode(value: unknown): unknown {
  if (typeof value === "number") return String(value);
  return typeof value === "string" ? value.trim() : value;
}

export class LoginDto {
  @Transform(({ value }) => normalizeEmail(value))
  @IsString()
  @IsNotEmpty()
  email!: string;

  @IsString()
  @IsNotEmpty()
  password!: string;
}

export class RegisterStartDto {
  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsNotEmpty({ message: "Укажите имя" })
  name!: string;

  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsNotEmpty({ message: "Укажите компанию" })
  company!: string;

  @Transform(({ value }) => normalizeEmail(value))
  @IsString()
  @IsEmail({}, { message: "Неверный формат почты" })
  email!: string;

  @IsString()
  @MinLength(MIN_PASSWORD, { message: `Пароль должен быть не короче ${MIN_PASSWORD} символов` })
  password!: string;
}

export class VerifyCodeDto {
  @Transform(({ value }) => normalizeEmail(value))
  @IsString()
  @IsEmail({}, { message: "Неверный формат почты" })
  email!: string;

  @Transform(({ value }) => normalizeCode(value))
  @IsString()
  @IsNotEmpty({ message: "Введите код из письма" })
  code!: string;
}

export class OtpRequestDto {
  @Transform(({ value }) => normalizeEmail(value))
  @IsString()
  @IsEmail({}, { message: "Неверный формат почты" })
  email!: string;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  current!: string;

  @IsString()
  @IsNotEmpty()
  next!: string;
}
