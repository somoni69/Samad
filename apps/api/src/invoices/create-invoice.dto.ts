import { Transform, Type } from "class-transformer";
import { IsArray, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Min, ValidateNested } from "class-validator";
import type { Currency, InvoiceSettlement } from "@wedom/shared";

const CURRENCIES: Currency[] = ["USD", "TJS"];
const SETTLEMENTS: InvoiceSettlement[] = ["debt", "paid"];
const QUANTITY_MESSAGE = "Количество должно быть больше нуля";
const PRICE_MESSAGE = "Цена не может быть отрицательной";

export class InvoiceLineDto {
  @IsString()
  @IsNotEmpty()
  material!: string;

  @IsString()
  @IsNotEmpty()
  unit!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 }, { message: QUANTITY_MESSAGE })
  @Min(0.001, { message: QUANTITY_MESSAGE })
  quantity!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: PRICE_MESSAGE })
  @Min(0, { message: PRICE_MESSAGE })
  price!: number;
}

export class CreateInvoiceDto {
  @IsString()
  @IsNotEmpty()
  projectId!: string;

  @IsString()
  @IsNotEmpty()
  counterpartyId!: string;

  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  supplierDoc!: string;

  @IsIn(SETTLEMENTS)
  settlement!: InvoiceSettlement;

  @IsIn(CURRENCIES)
  currency!: Currency;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  @IsOptional()
  @IsString()
  material?: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 }, { message: QUANTITY_MESSAGE })
  @Min(0.001, { message: QUANTITY_MESSAGE })
  quantity?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: PRICE_MESSAGE })
  @Min(0, { message: PRICE_MESSAGE })
  price?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  lines?: InvoiceLineDto[];

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  accountId?: string;
}
