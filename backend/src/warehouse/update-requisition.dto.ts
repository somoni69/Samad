import { Transform, Type } from "class-transformer";
import { IsIn, IsNotEmpty, IsNumber, IsString, Min } from "class-validator";
import type { RequisitionType } from "@wedom/shared";

const TYPES: RequisitionType[] = ["writeoff", "transfer", "purchase"];
const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class UpdateRequisitionDto {
  @IsIn(TYPES)
  type!: RequisitionType;

  @IsString()
  @IsNotEmpty()
  fromProjectId!: string;

  @Transform(trim)
  @IsString()
  toLabel!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  material!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  unit!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantity!: number;
}
