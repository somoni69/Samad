import { Transform, Type } from "class-transformer";
import { IsBoolean, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min, ValidateIf } from "class-validator";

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

/** Padding above and below the building inside the photo, as fractions of the image frame. */
export class FacadeFitDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(0.45)
  top!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(0.45)
  bottom!: number;
}

export class SetForemanDto {
  /** null clears the foreman, as demoStore.setBlockForeman stores an empty id. */
  @ValidateIf((_, value) => value !== null)
  @IsString()
  employeeId!: string | null;
}

export class UpdateProjectDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  address?: string;
}

export class UpdateBlockDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  floors?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  entrances?: number;
}
