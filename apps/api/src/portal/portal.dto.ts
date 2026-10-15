import { IsString } from "class-validator";

export class PortalLoginDto {
  @IsString()
  phone!: string;
}
