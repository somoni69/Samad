import { Transform, Type } from "class-transformer";
import { IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class CreateEmployeeDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  fullName!: string;

  @Transform(trim)
  @IsString()
  position!: string;

  @Transform(trim)
  @IsString()
  department!: string;

  @Transform(trim)
  @IsString()
  phone!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  salaryTjs!: number;
}

/** salesPercent is edited with the commission settings, so it is not part of the card. */
export class UpdateEmployeeDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  fullName?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  position?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  department?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  phone?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  salaryTjs?: number;

  @IsOptional()
  @IsIn(["active", "dismissed"])
  status?: "active" | "dismissed";
}
