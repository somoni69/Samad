import { Module } from "@nestjs/common";
import { NotificationsController } from "./notifications.controller";
import { NotificationsService } from "./notifications.service";
import { OverdueScheduler } from "./overdue-scheduler";

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, OverdueScheduler],
})
export class NotificationsModule {}
