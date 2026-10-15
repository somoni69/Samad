import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { CreateTaskDto } from "./create-task.dto";
import { TasksService } from "./tasks.service";

@Controller("tasks")
export class TasksController {
  constructor(private readonly service: TasksService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Post()
  add(@Body() body: CreateTaskDto, @CurrentUser() user: AuthUser) {
    return this.service.add(body, user.name);
  }

  @Post(":id/toggle")
  @HttpCode(HttpStatus.OK)
  toggle(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.service.toggle(id, user.name);
  }
}
