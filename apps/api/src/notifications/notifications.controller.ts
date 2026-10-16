import { Controller, ForbiddenException, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { NotificationsService } from "./notifications.service";

@Controller("notifications")
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.notifications.list(user);
  }

  @Get("unread-count")
  unreadCount(@CurrentUser() user: AuthUser) {
    return this.notifications.unreadCount(user);
  }

  @Post("read-all")
  @HttpCode(HttpStatus.OK)
  markAllRead(@CurrentUser() user: AuthUser) {
    return this.notifications.markAllRead(user);
  }

  /** Runs the overdue scan now (the scheduler does it every 10 minutes); director only. */
  @Post("scan-overdue")
  @HttpCode(HttpStatus.OK)
  scan(@CurrentUser() user: AuthUser) {
    if (user.role !== "director") throw new ForbiddenException("Only a director can run the scan");
    return this.notifications.scanOverdue();
  }

  @Post(":id/read")
  @HttpCode(HttpStatus.OK)
  markRead(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.notifications.markRead(id, user);
  }
}
