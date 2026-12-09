import { Transform, Type } from "class-transformer";
import { IsInt, IsNotEmpty, IsString, Matches, MaxLength, Min } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

/** Переоформление: the unit the buyer moves to, how the rest of the new price is split, and why. */
export class ReissueContractDto {
  @IsString()
  @IsNotEmpty()
  unitId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  installmentCount!: number;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  firstDue!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}
