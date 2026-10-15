import { Transform, Type } from "class-transformer";
import { IsNotEmpty, IsNumber, IsOptional, IsString, ValidateIf } from "class-validator";

function trimString(value: unknown): unknown {
  return typeof value === "string" ? value.trim() : value;
}

export class CreateAssetDto {
  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsNotEmpty()
  name!: string;

  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsNotEmpty()
  inventoryNo!: string;

  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsNotEmpty()
  molId!: string;

  @Transform(({ value }) => trimString(value))
  @IsString()
  location!: string;

  @Transform(({ value }) => (value === "" ? null : trimString(value)))
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  projectId?: string | null;

  @Type(() => Number)
  @IsNumber()
  bookValueTjs!: number;

  @Type(() => Number)
  @IsNumber()
  depreciationTjs!: number;
}
