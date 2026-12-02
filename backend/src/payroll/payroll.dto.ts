import { Type } from "class-transformer";
import { IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Min } from "class-validator";

export class AccruePayrollDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}$/)
  period!: string;
}

export class AdjustPayrollDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  bonus?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  advance?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  deduction?: number;
}

export class PayPayrollDto {
  /** TJS bank account the salary leaves; without it the first bank account in TJS is used. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  accountId?: string;
}

export class PayPayrollPeriodDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}$/)
  period!: string;

  /** A whole month leaves one account: it is chosen, never guessed. */
  @IsString()
  @IsNotEmpty()
  accountId!: string;
}
