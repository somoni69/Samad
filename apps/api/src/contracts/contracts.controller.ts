import { Controller, Get, Param } from "@nestjs/common";
import { ContractsService } from "./contracts.service";

@Controller("contracts")
export class ContractsController {
  constructor(private readonly contracts: ContractsService) {}

  @Get()
  list() {
    return this.contracts.list();
  }

  @Get(":id")
  get(@Param("id") id: string) {
    return this.contracts.get(id);
  }
}
