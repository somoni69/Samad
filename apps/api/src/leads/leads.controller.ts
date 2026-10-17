import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { CreateLeadDto, MoveLeadDto } from "./lead.dto";
import { LeadsService } from "./leads.service";

@Controller("leads")
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  @Get()
  @RequirePermission("leads", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.leads.list(user.tenantId);
  }

  @Post()
  @RequirePermission("leads", "create")
  create(@Body() body: CreateLeadDto, @CurrentUser() user: AuthUser) {
    return this.leads.create(user.tenantId, body);
  }

  @Post(":id/stage")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("leads", "edit")
  move(@Param("id") id: string, @Body() body: MoveLeadDto, @CurrentUser() user: AuthUser) {
    return this.leads.move(user.tenantId, id, body.stage);
  }
}
