import { Transform, Type } from "class-transformer";
import { IsBoolean, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min, ValidateIf } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class CreateProjectDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  name!: string;

  @Transform(trim)
  @IsString()
  address!: string;
}

export class CreateBlockDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  name!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  floors!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  entrances!: number;
}

export class ShowProgressDto {
  @IsBoolean()
  value!: boolean;
}

export class PlannedBudgetDto {
  @Type(() => Number)
  @IsNumber()
  plannedBudgetTjs!: number;
}

export class FacadeDto {
  @IsOptional()
  @IsString()
  dataUrl?: string | null;
}

export class SetForemanDto {
  /** null clears the foreman, as demoStore.setBlockForeman stores an empty id. */
  @ValidateIf((_, value) => value !== null)
  @IsString()
  employeeId!: string | null;
}
