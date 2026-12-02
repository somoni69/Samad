import { IsOptional, IsString } from "class-validator";

export class PortalLoginDto {
  @IsString()
  phone!: string;

  @IsOptional()
  @IsString()
  code?: string;
}
