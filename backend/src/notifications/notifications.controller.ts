import { Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { NotificationsService } from "./notifications.service";

@Controller("notifications")
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @RequirePermission("notifications", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.notifications.list(user);
  }

  @Get("unread-count")
  @RequirePermission("notifications", "view")
  unreadCount(@CurrentUser() user: AuthUser) {
    return this.notifications.unreadCount(user);
  }

  @Post("read-all")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("notifications", "view")
  markAllRead(@CurrentUser() user: AuthUser) {
    return this.notifications.markAllRead(user);
  }

  @Post("clear-read")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("notifications", "view")
  clearRead(@CurrentUser() user: AuthUser) {
    return this.notifications.clearRead(user);
  }

  /** Runs the overdue scan for this tenant now (the scheduler walks every tenant on its own). */
  @Post("scan-overdue")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("notifications", "view")
  scan(@CurrentUser() user: AuthUser) {
    return this.notifications.scanOverdue(user.tenantId);
  }

  @Post(":id/read")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("notifications", "view")
  markRead(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.notifications.markRead(id, user);
  }
}
