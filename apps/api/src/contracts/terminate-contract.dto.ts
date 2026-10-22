import { Transform } from "class-transformer";
import { IsNotEmpty, IsString } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class TerminateContractDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  reason!: string;
}
