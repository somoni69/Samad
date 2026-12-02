import { Transform } from "class-transformer";
import { IsNotEmpty, IsOptional, IsString } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class UpdateClientDto {
  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  fullName?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  phone?: string;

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

  @Transform(trim)
  @IsOptional()
  @IsString()
  note?: string;
}
