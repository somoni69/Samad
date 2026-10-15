import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { CreateContractDto } from "./create-contract.dto";
import { ContractsService } from "./contracts.service";

@Controller("contracts")
export class ContractsController {
  constructor(private readonly contracts: ContractsService) {}

  @Get()
  list() {
    return this.contracts.list();
  }

  @Post()
  create(@Body() body: CreateContractDto, @CurrentUser() user: AuthUser) {
    return this.contracts.create(body, user.name);
  }

  @Get(":id")
  get(@Param("id") id: string) {
    return this.contracts.get(id);
  }
}
