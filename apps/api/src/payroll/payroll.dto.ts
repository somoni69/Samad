import { IsString, Matches } from "class-validator";

export class AccruePayrollDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}$/)
  period!: string;
}
