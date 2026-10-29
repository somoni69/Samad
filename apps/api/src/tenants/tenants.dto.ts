import { Transform } from "class-transformer";
import { IsNotEmpty, IsNumber, IsOptional, IsString, Min } from "class-validator";

function trimString(value: unknown): unknown {
  return typeof value === "string" ? value.trim() : value;
}

/**
 * The company card of the caller's own tenant. There is no tenantId here on purpose: the company
 * comes from the session, so a body field can never point the update at another tenant.
 */
export class UpdateTenantDto {
  @IsOptional()
  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsNotEmpty({ message: "Укажите название компании" })
  name?: string;

  /** An empty INN is a valid state: the director fills it in once the company is registered. */
  @IsOptional()
  @Transform(({ value }) => trimString(value))
  @IsString()
  inn?: string;

  @IsOptional()
  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsNotEmpty({ message: "Укажите город" })
  city?: string;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false }, { message: "Тариф должен быть числом" })
  @Min(0, { message: "Тариф не может быть отрицательным" })
  tariffPerUnit?: number;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false }, { message: "Минимальный пакет должен быть числом" })
  @Min(0, { message: "Минимальный пакет не может быть отрицательным" })
  minAnnualFee?: number;
}
