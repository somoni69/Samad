import { Transform, Type } from "class-transformer";
import { IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Min } from "class-validator";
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
