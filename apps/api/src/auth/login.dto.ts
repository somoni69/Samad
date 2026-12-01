import { Transform } from "class-transformer";
import { IsEmail, IsNotEmpty, IsString, MaxLength } from "class-validator";

function trimString(value: unknown): unknown {
  return typeof value === "string" ? value.trim() : value;
}

function normalizeCode(value: unknown): unknown {
  if (typeof value === "number") return String(value);
  return typeof value === "string" ? value.trim() : value;
}

/** The login is the e-mail or the phone of the account. */
export class PasswordLoginDto {
  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsNotEmpty({ message: "Введите почту или телефон" })
  @MaxLength(200)
  login!: string;

  @IsString()
  @IsNotEmpty({ message: "Введите пароль" })
  @MaxLength(200)
  password!: string;
}

export class ChangePasswordDto {
  /** Empty when the person has no password yet. */
  @IsString()
  @MaxLength(200)
  current!: string;

  @IsString()
  @MaxLength(200)
  next!: string;
}

export class SmsRequestDto {
  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsNotEmpty({ message: "Введите номер телефона" })
  @MaxLength(40)
  phone!: string;
}

export class SmsVerifyDto extends SmsRequestDto {
  @Transform(({ value }) => normalizeCode(value))
  @IsString()
  @IsNotEmpty({ message: "Введите код из SMS" })
  @MaxLength(12)
  code!: string;
}

export class RegisterStartDto extends SmsRequestDto {
  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsNotEmpty({ message: "Укажите имя" })
  @MaxLength(120)
  name!: string;

  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsNotEmpty({ message: "Укажите компанию" })
  @MaxLength(160)
  company!: string;

  @Transform(({ value }) => (typeof value === "string" ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: "Неверный формат почты" })
  @MaxLength(200)
  email!: string;
}

export class RegisterVerifyDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: "Неверный формат почты" })
  email!: string;

  @Transform(({ value }) => normalizeCode(value))
  @IsString()
  @IsNotEmpty({ message: "Введите код из SMS" })
  @MaxLength(12)
  code!: string;
}
