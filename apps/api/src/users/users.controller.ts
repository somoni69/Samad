import { Body, Controller, ForbiddenException, Get, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { CreateUserDto } from "./create-user.dto";
import { UsersService } from "./users.service";

@Controller("users")
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list() {
    return this.users.list();
  }

  @Post()
  create(@Body() body: CreateUserDto, @CurrentUser() user: AuthUser) {
    // demo canSee(): the users module is director-only
    if (user.role !== "director") throw new ForbiddenException("Only a director can manage users");
    return this.users.create(body);
  }
}
