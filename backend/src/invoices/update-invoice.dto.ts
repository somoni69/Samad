import { Transform } from "class-transformer";
import { IsNotEmpty, IsOptional, IsString } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class UpdateInvoiceDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  supplierDoc?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  note?: string;
}
