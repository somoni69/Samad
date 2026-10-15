import { Body, Controller, Get, Post } from "@nestjs/common";
import { CreateCounterpartyDto } from "./create-counterparty.dto";
import { CounterpartiesService } from "./counterparties.service";

@Controller("counterparties")
export class CounterpartiesController {
  constructor(private readonly service: CounterpartiesService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Post()
  create(@Body() body: CreateCounterpartyDto) {
    return this.service.create(body);
  }
}
