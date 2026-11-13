import { ArrayUnique, IsArray, IsIn, IsInt, IsNumber, IsOptional, Max, Min, ValidateIf } from "class-validator";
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
