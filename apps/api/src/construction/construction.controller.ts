import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { ConstructionService } from "./construction.service";
import { ProgressDto } from "./progress.dto";

@Controller("construction")
export class ConstructionController {
  constructor(private readonly service: ConstructionService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Post(":id/progress")
  @HttpCode(HttpStatus.OK)
  setProgress(@Param("id") id: string, @Body() body: ProgressDto, @CurrentUser() user: AuthUser) {
    return this.service.setProgress(id, body.progressPct, user.name);
  }
}
