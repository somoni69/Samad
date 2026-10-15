import { Body, Controller, Get, Post } from "@nestjs/common";
import { CreateClientDto } from "./create-client.dto";
import { ClientsService } from "./clients.service";

@Controller("clients")
export class ClientsController {
  constructor(private readonly clients: ClientsService) {}

  @Get()
  list() {
    return this.clients.list();
  }

  @Post()
  create(@Body() body: CreateClientDto) {
    return this.clients.create(body);
  }
}
