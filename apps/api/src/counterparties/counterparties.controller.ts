import { Body, Controller, Get, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { CreateCounterpartyDto } from "./create-counterparty.dto";
import { CounterpartiesService } from "./counterparties.service";

@Controller("counterparties")
export class CounterpartiesController {
  constructor(private readonly service: CounterpartiesService) {}

  @Get()
  @RequirePermission("counterparties", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.service.list(user.tenantId);
  }

  @Post()
  @RequirePermission("counterparties", "create")
  create(@Body() body: CreateCounterpartyDto, @CurrentUser() user: AuthUser) {
    return this.service.create(user.tenantId, body);
  }
}
