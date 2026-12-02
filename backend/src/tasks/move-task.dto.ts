import { IsIn } from "class-validator";

export class MoveTaskDto {
  @IsIn(["overdue", "today", "tomorrow", "week", "next_week", "later"])
  bucket!: string;
}
