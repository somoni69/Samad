import { Transform } from "class-transformer";
import { IsIn, IsNotEmpty, IsString } from "class-validator";
import type { Role } from "@wedom/shared";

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

  @Transform(({ value }) => trimString(value))
  @IsString()
  phone!: string;

  @IsString()
  @IsIn(ROLES)
  role!: Role;

  @Transform(({ value }) => trimString(value))
  @IsString()
  position!: string;
}
