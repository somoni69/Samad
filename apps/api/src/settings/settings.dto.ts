import { Transform, Type } from "class-transformer";
import { IsBoolean, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class ToggleModuleDto {
  @IsBoolean()
  enabled!: boolean;
}

export class UpdateRuleDto {
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  thresholdUsd?: number;
}

/** Template text only: nothing is ever sent from here (no SMS/WhatsApp/Telegram integration). */
export class CreateSmsTemplateDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsIn(["sms", "whatsapp"])
  channel!: "sms" | "whatsapp";

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  body!: string;
}

export class UpdateSmsTemplateDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsIn(["sms", "whatsapp"])
  channel?: "sms" | "whatsapp";

  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  body?: string;
}
