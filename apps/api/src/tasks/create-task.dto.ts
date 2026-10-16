import { Transform } from "class-transformer";
import { IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class CreateTaskDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsIn(["schedule", "reminder", "housing", "installment_call"])
  category!: string;

  @IsIn(["overdue", "today", "tomorrow", "week", "next_week", "later"])
  bucket!: string;

  @IsOptional()
  @IsString()
  projectId?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  /** Employee the task is assigned to (default: the director, as in demo). */
  @IsOptional()
  @IsString()
  assigneeId?: string;
}
