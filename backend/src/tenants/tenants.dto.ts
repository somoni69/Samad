import { Transform } from "class-transformer";
import { IsNotEmpty, IsOptional, IsString } from "class-validator";

function trimString(value: unknown): unknown {
  return typeof value === "string" ? value.trim() : value;
}

/**
 * The company card of the caller's own tenant. There is no tenantId here on purpose: the company
 * comes from the session, so a body field can never point the update at another tenant.
 * Tariff and minimum fee are not here either: they are Samad's prices, set in the admin panel.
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
}
