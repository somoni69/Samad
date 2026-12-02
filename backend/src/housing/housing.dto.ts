import { Transform, Type } from "class-transformer";
import { IsNotEmpty, IsNumber, IsOptional, IsString, Min } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class AccrueHousingDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  period!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  tariff!: number;
}

export class PayHousingDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount!: number;

  @IsOptional()
  @IsString()
  accountId?: string;
}

export class CreateHousingRequestDto {
  @IsString()
  @IsNotEmpty()
  unitId!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  text!: string;

  @Transform(trim)
  @IsString()
  phone!: string;
}

export class UpdateHousingChargeDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  tariff?: number;
}

export class UpdateHousingRequestDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  unitId?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  text?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  phone?: string;
}
