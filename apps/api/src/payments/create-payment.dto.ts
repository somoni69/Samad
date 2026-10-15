import { Type } from "class-transformer";
import { IsIn, IsNotEmpty, IsNumber, IsString, Matches, Min } from "class-validator";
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

  @IsString()
  @IsNotEmpty()
  purpose!: string;
}
