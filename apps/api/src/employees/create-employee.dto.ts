import { Transform, Type } from "class-transformer";
import { IsNotEmpty, IsNumber, IsString, Min } from "class-validator";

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
