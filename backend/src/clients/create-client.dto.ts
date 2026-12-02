import { Transform } from "class-transformer";
import { IsNotEmpty, IsOptional, IsString } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class CreateClientDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  fullName!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  phone!: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  passportSeries?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  inn?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  address?: string;

  /** Optional and never invented: an empty string is stored when the office did not fill it in. */
  @Transform(trim)
  @IsOptional()
  @IsString()
  birthDate?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  passportIssuedBy?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  passportIssuedAt?: string;
}
