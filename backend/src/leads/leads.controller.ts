import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { CreateLeadDto, CreateLeadNoteDto, MoveLeadDto, UpdateLeadDto } from "./lead.dto";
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
    return this.leads.create(user.tenantId, body, user.name);
  }

  @Post(":id/stage")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("leads", "edit")
  move(@Param("id") id: string, @Body() body: MoveLeadDto, @CurrentUser() user: AuthUser) {
    return this.leads.move(user.tenantId, id, body.stage, user.name);
  }

  @Post(":id/notes")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("leads", "edit")
  note(@Param("id") id: string, @Body() body: CreateLeadNoteDto, @CurrentUser() user: AuthUser) {
    return this.leads.addNote(user.tenantId, id, body, user.name);
  }

  @Patch(":id")
  @RequirePermission("leads", "edit")
  update(@Param("id") id: string, @Body() body: UpdateLeadDto, @CurrentUser() user: AuthUser) {
    return this.leads.update(user.tenantId, id, body, user.name);
  }

  @Delete(":id")
  @RequirePermission("leads", "edit")
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.leads.remove(user.tenantId, id, user.name);
  }
}
