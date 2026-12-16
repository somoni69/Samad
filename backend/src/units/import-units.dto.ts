import { Type } from "class-transformer";
import { IsArray, IsIn, IsInt, IsNumber, IsOptional, IsPositive, IsString, Matches, Min, ValidateNested } from "class-validator";
import type { Currency, UnitCategory } from "@wedom/shared";

const CATEGORIES: UnitCategory[] = ["apartment", "penthouse", "commercial", "parking", "storage"];
const CURRENCIES: Currency[] = ["USD", "TJS"];

export class ImportUnitRowDto {
  @Type(() => Number)
  @IsInt()
  entrance!: number;

  @Type(() => Number)
  @IsInt()
  floor!: number;

  @IsString()
  unitNumber!: string;

  @IsIn(CATEGORIES)
  category!: UnitCategory;

  @Type(() => Number)
  @IsInt()
  rooms!: number;

  @Type(() => Number)
  @IsNumber()
  areaSqm!: number;

  @Type(() => Number)
  @IsNumber()
  pricePerSqm!: number;

  @IsIn(CURRENCIES)
  currency!: Currency;
}

export class ImportUnitsDto {
  @IsString()
  blockId!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImportUnitRowDto)
  rows!: ImportUnitRowDto[];
}

export class CreateUnitDto extends ImportUnitRowDto {
  @IsString()
  blockId!: string;
}

/** Status is missing on purpose: reservation and sale belong to the chess board and the contract. */
export class UpdateUnitDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  entrance?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  floor?: number;

  @IsOptional()
  @IsString()
  unitNumber?: string;

  @IsOptional()
  @IsIn(CATEGORIES)
  category?: UnitCategory;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  rooms?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  areaSqm?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  pricePerSqm?: number;

  @IsOptional()
  @IsIn(CURRENCIES)
  currency?: Currency;
}

export class BookUnitDto {
  @IsString()
  clientId!: string;

  /** Last day of the booking, `YYYY-MM-DD`. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Срок брони — дата в формате ГГГГ-ММ-ДД" })
  until!: string;
}
