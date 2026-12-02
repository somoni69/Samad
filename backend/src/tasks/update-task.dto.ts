import { Transform } from "class-transformer";
import { IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

/** Partial task edit: only the sent fields change; the due date follows a new bucket. */
export class UpdateTaskDto {
  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  title?: string;

  @IsOptional()
  @IsIn(["schedule", "reminder", "housing", "installment_call"])
  category?: string;

  @IsOptional()
  @IsIn(["overdue", "today", "tomorrow", "week", "next_week", "later"])
  bucket?: string;

  /** Empty string clears the link, null is not accepted (JSON omit = keep). */
  @IsOptional()
  @IsString()
  projectId?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  assigneeId?: string;
}
