import { Type } from "class-transformer";
import { IsInt, IsNotEmpty, IsNumber, IsString, Matches, Min } from "class-validator";

export class CreateContractDto {
  @IsString()
  @IsNotEmpty()
  unitId!: string;

  @IsString()
  @IsNotEmpty()
  clientId!: string;

  @IsString()
  @IsNotEmpty()
  managerId!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  downPayment!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  installmentCount!: number;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  firstDue!: string;
}
