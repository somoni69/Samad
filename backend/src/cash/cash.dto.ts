import { Transform, Type } from "class-transformer";
import { IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, MaxLength, Min } from "class-validator";
import type { AccountType, CashType, Currency } from "@wedom/shared";

const CASH_TYPES: CashType[] = ["income", "expense", "exchange", "transfer"];
const CURRENCIES: Currency[] = ["USD", "TJS"];
const ACCOUNT_TYPES: AccountType[] = ["cash", "safe", "bank", "acquiring"];
const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class PostCashDto {
  @IsIn(CASH_TYPES)
  type!: CashType;

  @IsString()
  @IsNotEmpty()
  accountId!: string;

  @IsOptional()
  @IsString()
  counterAccountId?: string;

  @IsOptional()
  @IsString()
  projectId?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  counterpartyId?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount!: number;

  @IsIn(CURRENCIES)
  currency!: Currency;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  purpose!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  txDate!: string;
}

export class CreateRateDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  buyUsdToTjs!: number;

  /** The sell price as an exchange board says it, somoni per dollar (10,95). Takes precedence over sellTjsToUsd. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  sellUsdToTjs?: number;

  /** The stored form: dollars per somoni. Without either the office sells dollars at the buy price. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0.00000001)
  sellTjsToUsd?: number;
}

/** Only the quotes are editable: the date is when the office entered them. */
export class UpdateRateDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  buyUsdToTjs?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  sellUsdToTjs?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0.00000001)
  sellTjsToUsd?: number;
}

export class CreateAccountDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsIn(ACCOUNT_TYPES)
  type!: AccountType;

  @IsIn(CURRENCIES)
  currency!: Currency;
}

export class CreateCategoryDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsIn(["income", "expense"])
  kind!: "income" | "expense";
}

export class UpdateAccountDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsIn(ACCOUNT_TYPES)
  type?: AccountType;

  @IsOptional()
  @IsIn(CURRENCIES)
  currency?: Currency;
}

export class UpdateCategoryDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsIn(["income", "expense"])
  kind?: "income" | "expense";
}

/** Only the descriptive fields change: amount, account and type are fixed once the order is posted. */
export class UpdateCashDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  purpose?: string;

  @IsOptional()
  @IsString()
  projectId?: string | null;

  @IsOptional()
  @IsString()
  categoryId?: string | null;

  @IsOptional()
  @IsString()
  counterpartyId?: string | null;
}
