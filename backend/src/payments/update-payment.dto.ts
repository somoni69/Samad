import { Transform } from "class-transformer";
import { IsNotEmpty, IsString, MaxLength } from "class-validator";

/** A posted payment keeps its amount, date and contract: only the wording of the purpose can be corrected. */
export class UpdatePaymentDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  purpose!: string;
}
