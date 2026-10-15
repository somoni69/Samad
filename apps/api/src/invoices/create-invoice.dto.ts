import { Type } from "class-transformer";
import { IsArray, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, ValidateNested } from "class-validator";
import type { Currency, InvoiceSettlement } from "@wedom/shared";

const CURRENCIES: Currency[] = ["USD", "TJS"];
const SETTLEMENTS: InvoiceSettlement[] = ["debt", "paid"];

export class InvoiceLineDto {
  @IsString()
  @IsNotEmpty()
  material!: string;

  @IsString()
  @IsNotEmpty()
  unit!: string;

  @Type(() => Number)
  @IsNumber()
  quantity!: number;

  @Type(() => Number)
  @IsNumber()
  price!: number;
}

export class CreateInvoiceDto {
  @IsString()
  @IsNotEmpty()
  projectId!: string;

  @IsString()
  @IsNotEmpty()
  counterpartyId!: string;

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
  @IsNumber()
  quantity?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  price?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  lines?: InvoiceLineDto[];

  @IsOptional()
  @IsString()
  note?: string;
}
