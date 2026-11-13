import { Body, Controller, Get, Param, Patch, UseGuards } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { UpdateLicenceDto } from "./admin.dto";
import { PlatformAdminGuard } from "./admin.guard";
import { AdminService } from "./admin.service";

/** Samad's admin panel: every customer company, its packages, seats, status and prices. */
@Controller("admin")
@UseGuards(PlatformAdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get("tenants")
  list() {
    return this.admin.list();
  }

  @Patch("tenants/:id")
  update(@Param("id") id: string, @Body() body: UpdateLicenceDto, @CurrentUser() user: AuthUser) {
    return this.admin.update(id, body, user.email);
  }
}
