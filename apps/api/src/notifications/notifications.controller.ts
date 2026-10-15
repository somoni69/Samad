import { Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { NotificationsService } from "./notifications.service";

@Controller("notifications")
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list() {
    return this.notifications.list();
  }

  @Post("read-all")
  @HttpCode(HttpStatus.OK)
  markAllRead() {
    return this.notifications.markAllRead();
  }

  @Post(":id/read")
  @HttpCode(HttpStatus.OK)
  markRead(@Param("id") id: string) {
    return this.notifications.markRead(id);
  }
}
