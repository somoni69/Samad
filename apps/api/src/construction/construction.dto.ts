import { Transform, Type } from "class-transformer";
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
  registerDecorator,
  type ValidationOptions,
} from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

/** Empty optional text is stored as NULL, as in demoStore.addWork/updateWork. */
const trimToNull = ({ value }: { value: unknown }) => {
  if (typeof value !== "string") return value;
  const text = value.trim();
  return text ? text : null;
};

/** Strict calendar date in YYYY-MM-DD, the format the schedule UI sends. */
export function IsDateOnly(options?: ValidationOptions) {
  return (target: object, propertyName: string): void => {
    registerDecorator({
      name: "isDateOnly",
      target: target.constructor,
      propertyName,
      options,
      validator: {
        validate(value: unknown): boolean {
          if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
          const [year, month, day] = value.split("-").map(Number);
          const date = new Date(Date.UTC(year, month - 1, day));
          return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
        },
        defaultMessage(): string {
          return "Дата должна быть в формате ГГГГ-ММ-ДД";
        },
      },
    });
  };
}

export class CreateWorkDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  blockId!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  stageName!: string;

  @IsDateOnly()
  plannedStart!: string;

  @IsDateOnly()
  plannedEnd!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  responsibleId?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  afterId?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @Type(() => Number)
  @IsInt()
  offsetDays?: number;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(500)
  note?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  costTjs?: number | null;
}

export class UpdateWorkDto {
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  stageName?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsDateOnly()
  plannedStart?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsDateOnly()
  plannedEnd?: string;

  @IsOptional()
  @IsDateOnly()
  factStart?: string | null;

  @IsOptional()
  @IsDateOnly()
  factEnd?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @Type(() => Number)
  @IsNumber()
  progressPct?: number;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(500)
  note?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  costTjs?: number | null;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  afterId?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @Type(() => Number)
  @IsInt()
  offsetDays?: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  responsibleId?: string | null;
}

export class MoveWorkDto {
  @Type(() => Number)
  @IsNumber()
  deltaDays!: number;
}
