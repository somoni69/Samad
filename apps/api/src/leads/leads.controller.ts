import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CreateLeadDto, MoveLeadDto } from "./lead.dto";
import { LeadsService } from "./leads.service";

@Controller("leads")
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  @Get()
  list() {
    return this.leads.list();
  }

  @Post()
  create(@Body() body: CreateLeadDto) {
    return this.leads.create(body);
  }

  @Post(":id/stage")
  @HttpCode(HttpStatus.OK)
  move(@Param("id") id: string, @Body() body: MoveLeadDto) {
    return this.leads.move(id, body.stage);
  }
}
