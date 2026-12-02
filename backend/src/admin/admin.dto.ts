import { ArrayUnique, IsArray, IsIn, IsInt, IsNumber, IsOptional, Matches, Max, Min, ValidateIf } from "class-validator";
import { PACKAGE_IDS, type PackageId } from "@wedom/shared";

/** What Samad's staff may change about a customer company. Every field is optional: send only what changes. */
export class UpdateLicenceDto {
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(PACKAGE_IDS, { each: true, message: "Неизвестный пакет" })
  packages?: PackageId[];

  /** Active accounts the company may have; null removes the limit. */
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsInt({ message: "Число мест — целое" })
  @Min(1, { message: "Нужно хотя бы одно место: директору" })
  @Max(10_000)
  seatLimit?: number | null;

  /** Last day of the trial, `YYYY-MM-DD`; null removes the end date. Ignored once the licence is paid. */
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Дата «пробный доступ до» — в виде ГГГГ-ММ-ДД" })
  paidUntil?: string | null;

  /** Day of the one-time payment, `YYYY-MM-DD`: the licence becomes permanent. Null marks it unpaid again. */
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Дата оплаты — в виде ГГГГ-ММ-ДД" })
  paidAt?: string | null;

  @IsOptional()
  @IsIn(["active", "blocked"])
  status?: "active" | "blocked";

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false }, { message: "Тариф должен быть числом" })
  @Min(0)
  tariffPerUnit?: number;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false }, { message: "Минимальный пакет должен быть числом" })
  @Min(0)
  minAnnualFee?: number;
}
