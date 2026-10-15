import { Type } from "class-transformer";
import { IsNumber } from "class-validator";

export class ProgressDto {
  @Type(() => Number)
  @IsNumber()
  progressPct!: number;
}
