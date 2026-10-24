import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { AssignTaskDto } from "./assign-task.dto";
import { CreateTaskDto } from "./create-task.dto";
import { MoveTaskDto } from "./move-task.dto";
import { UpdateTaskDto } from "./update-task.dto";
import { TasksService } from "./tasks.service";

@Controller("tasks")
export class TasksController {
  constructor(private readonly service: TasksService) {}

  @Get()
  @RequirePermission("today", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.service.list(user.tenantId, user.id);
  }

  @Post()
  @RequirePermission("today", "create")
  add(@Body() body: CreateTaskDto, @CurrentUser() user: AuthUser) {
    return this.service.add(user.tenantId, body, user);
  }

  @Post(":id/bucket")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("today", "edit")
  move(@Param("id") id: string, @Body() body: MoveTaskDto, @CurrentUser() user: AuthUser) {
    return this.service.move(user.tenantId, id, body.bucket, user.name);
  }

  @Post(":id/toggle")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("today", "edit")
  toggle(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.service.toggle(user.tenantId, id, user.name);
  }

  @Post(":id/assignee")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("today", "edit")
  assign(@Param("id") id: string, @Body() body: AssignTaskDto, @CurrentUser() user: AuthUser) {
    return this.service.assign(user.tenantId, id, body.assigneeId, user);
  }

  @Patch(":id")
  @RequirePermission("today", "edit")
  update(@Param("id") id: string, @Body() body: UpdateTaskDto, @CurrentUser() user: AuthUser) {
    return this.service.update(user.tenantId, id, body, user);
  }

  @Delete(":id")
  @RequirePermission("today", "edit")
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.service.remove(user.tenantId, id, user.name);
  }
}
