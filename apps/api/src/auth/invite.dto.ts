import { Transform } from "class-transformer";
import { IsEmail, IsNotEmpty, IsString, MinLength } from "class-validator";
import { MIN_PASSWORD } from "@wedom/shared";

function normalizeEmail(value: unknown): unknown {
  return typeof value === "string" ? value.trim().toLowerCase() : value;
}

function normalizeCode(value: unknown): unknown {
  if (typeof value === "number") return String(value);
  return typeof value === "string" ? value.trim() : value;
}

/** The invited person proves the invitation with the code and sets their own password. */
export class InviteVerifyDto {
  @Transform(({ value }) => normalizeEmail(value))
  @IsString()
  @IsEmail({}, { message: "Неверный формат почты" })
  email!: string;

  @Transform(({ value }) => normalizeCode(value))
  @IsString()
  @IsNotEmpty({ message: "Введите код из письма" })
  code!: string;

  /** Stored as a hash only; the same minimum length as the demo login form enforces. */
  @IsString()
  @MinLength(MIN_PASSWORD, { message: `Пароль должен быть не короче ${MIN_PASSWORD} символов` })
  password!: string;
}
