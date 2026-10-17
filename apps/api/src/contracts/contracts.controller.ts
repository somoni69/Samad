import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { CreateContractDto } from "./create-contract.dto";
import { ContractsService } from "./contracts.service";

@Controller("contracts")
export class ContractsController {
  constructor(private readonly contracts: ContractsService) {}

  @Get()
  @RequirePermission("contracts", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.contracts.list(user.tenantId);
  }

  @Post()
  @RequirePermission("contracts", "create")
  create(@Body() body: CreateContractDto, @CurrentUser() user: AuthUser) {
    return this.contracts.create(user.tenantId, body, user.name);
  }

  @Get(":id")
  @RequirePermission("contracts", "view")
  get(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.contracts.get(user.tenantId, id);
  }
}
