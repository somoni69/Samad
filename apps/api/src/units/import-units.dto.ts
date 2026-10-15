import { Type } from "class-transformer";
import { IsArray, IsIn, IsInt, IsNumber, IsString, ValidateNested } from "class-validator";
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
