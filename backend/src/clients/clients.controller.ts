import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { CreateClientDto } from "./create-client.dto";
import { UpdateClientDto } from "./update-client.dto";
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
    return this.clients.create(user.tenantId, body, user.name);
  }

  @Patch(":id")
  @RequirePermission("clients", "edit")
  update(@Param("id") id: string, @Body() body: UpdateClientDto, @CurrentUser() user: AuthUser) {
    return this.clients.update(user.tenantId, id, body, user.name);
  }

  @Delete(":id")
  @RequirePermission("clients", "edit")
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.clients.remove(user.tenantId, id, user.name);
  }
}
