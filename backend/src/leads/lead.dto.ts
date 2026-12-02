import { Transform, Type } from "class-transformer";
import { IsBoolean, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, MaxLength, Min } from "class-validator";
import type { LeadSource, LeadStage } from "@wedom/shared";

const STAGES: LeadStage[] = ["new", "progress", "showing", "reserve", "contract", "lost"];
const SOURCES: LeadSource[] = ["instagram", "facebook", "site", "call", "banner"];
const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class CreateLeadDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  clientName!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  phone!: string;

  @IsIn(SOURCES)
  source!: LeadSource;

  @IsString()
  @IsNotEmpty()
  projectId!: string;

  @Transform(trim)
  @IsString()
  roomsLabel!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  budget!: number;

  @IsString()
  @IsNotEmpty()
  managerId!: string;
}

export class UpdateLeadDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  clientName?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  phone?: string;

  @IsOptional()
  @IsIn(SOURCES)
  source?: LeadSource;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  projectId?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  roomsLabel?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  budget?: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  managerId?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  nextFollowupAt?: string | null;

  @IsOptional()
  @IsBoolean()
  waiting?: boolean;
}

export class CreateLeadNoteDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  text!: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  nextFollowupAt?: string | null;

  @IsOptional()
  @IsBoolean()
  waiting?: boolean;
}

export class MoveLeadDto {
  @IsIn(STAGES)
  stage!: LeadStage;
}
