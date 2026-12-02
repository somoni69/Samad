import { Transform } from "class-transformer";
import { IsNotEmpty, IsString } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class CreateCounterpartyDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  name!: string;

  @Transform(trim)
  @IsString()
  inn!: string;

  @Transform(trim)
  @IsString()
  contact!: string;

  @Transform(trim)
  @IsString()
  phone!: string;

  @Transform(trim)
  @IsString()
  specialty!: string;
}
