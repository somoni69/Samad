import { Controller, Get } from "@nestjs/common";
import { WarehouseService } from "./warehouse.service";

@Controller("warehouse")
export class WarehouseController {
  constructor(private readonly warehouse: WarehouseService) {}

  @Get()
  list() {
    return this.warehouse.list();
  }
}
