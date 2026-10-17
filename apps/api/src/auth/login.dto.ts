import { Transform } from "class-transformer";
import { IsNotEmpty, IsString } from "class-validator";

export class LoginDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  email!: string;

  @IsString()
  @IsNotEmpty()
  password!: string;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  current!: string;

  @IsString()
  @IsNotEmpty()
  next!: string;
}
