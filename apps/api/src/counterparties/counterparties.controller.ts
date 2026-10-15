import { Controller, Get } from "@nestjs/common";
import { CounterpartiesService } from "./counterparties.service";

@Controller("counterparties")
export class CounterpartiesController {
  constructor(private readonly service: CounterpartiesService) {}

  @Get()
  list() {
    return this.service.list();
  }
}
