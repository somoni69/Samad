import { Transform, Type } from "class-transformer";
import { IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, MaxLength, Min } from "class-validator";
import type { PaymentType } from "@wedom/shared";

const PAYMENT_TYPES: PaymentType[] = ["down", "installment", "full", "reserve"];

export class CreatePaymentDto {
  @IsString()
  @IsNotEmpty()
  contractId!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount!: number;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  paidAt!: string;

  @IsIn(PAYMENT_TYPES)
  paymentType!: PaymentType;

  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  purpose!: string;

  /** Cash account the order is booked to; without it the first cash account in the contract currency is used. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  accountId?: string;
}
