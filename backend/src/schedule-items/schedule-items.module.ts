import { Module } from "@nestjs/common";
import { ScheduleItemsController } from "./schedule-items.controller";
import { ScheduleItemsService } from "./schedule-items.service";

@Module({
  controllers: [ScheduleItemsController],
  providers: [ScheduleItemsService],
})
export class ScheduleItemsModule {}
