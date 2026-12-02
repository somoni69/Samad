import { Transform } from "class-transformer";
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { MIN_PASSWORD, type Role } from "@wedom/shared";

const ROLES: Role[] = [
  "director",
  "accountant",
  "cashier",
  "sales_head",
  "sales_manager",
  "supply",
  "storekeeper",
  "foreman",
  "housing",
];

function trimString(value: unknown): unknown {
  return typeof value === "string" ? value.trim() : value;
}

export class CreateUserDto {
  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsNotEmpty()
  fullName!: string;

  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsNotEmpty()
  email!: string;

  /** The sign-in number: the person signs in with an SMS code sent to it, or with it and the password. */
  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsNotEmpty({ message: "Укажите телефон: по нему сотрудник входит в CRM" })
  phone!: string;

  @IsString()
  @IsIn(ROLES)
  role!: Role;

  @Transform(({ value }) => trimString(value))
  @IsString()
  position!: string;

  /** Optional: the person also signs in with the e-mail or phone and this password. Stored as a hash only. */
  @IsOptional()
  @IsString()
  @MinLength(MIN_PASSWORD, { message: `Пароль должен быть не короче ${MIN_PASSWORD} символов` })
  @MaxLength(200)
  password?: string;
}

export class SetPasswordDto {
  @IsString()
  @MinLength(MIN_PASSWORD, { message: `Пароль должен быть не короче ${MIN_PASSWORD} символов` })
  @MaxLength(200)
  password!: string;
}

/** fullName is not here: the employee card owns the name and both contours read it from there. */
export class UpdateUserDto {
  @IsOptional()
  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsNotEmpty()
  email?: string;

  @IsOptional()
  @Transform(({ value }) => trimString(value))
  @IsString()
  phone?: string;

  @IsOptional()
  @IsIn(ROLES)
  role?: Role;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
