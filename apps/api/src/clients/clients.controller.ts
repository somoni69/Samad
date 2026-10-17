import { Body, Controller, Get, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { CreateClientDto } from "./create-client.dto";
import { ClientsService } from "./clients.service";

@Controller("clients")
export class ClientsController {
  constructor(private readonly clients: ClientsService) {}

  @Get()
  @RequirePermission("clients", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.clients.list(user.tenantId);
  }

  @Post()
  @RequirePermission("clients", "create")
  create(@Body() body: CreateClientDto, @CurrentUser() user: AuthUser) {
    return this.clients.create(user.tenantId, body);
  }
}
