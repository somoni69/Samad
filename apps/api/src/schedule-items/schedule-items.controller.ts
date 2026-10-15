import { Controller, Get } from "@nestjs/common";
import { ScheduleItemsService } from "./schedule-items.service";

@Controller("schedule-items")
export class ScheduleItemsController {
  constructor(private readonly service: ScheduleItemsService) {}

  @Get()
  list() {
    return this.service.list();
  }
}
