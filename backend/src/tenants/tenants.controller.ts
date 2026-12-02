import { Body, Controller, Patch } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { UpdateTenantDto } from "./tenants.dto";
import { TenantsService } from "./tenants.service";

@Controller("tenants")
export class TenantsController {
  constructor(private readonly tenants: TenantsService) {}

  /** The company card of the caller's own tenant; the tenant itself is always the session one. */
  @Patch("me")
  @RequirePermission("users", "edit")
  update(@Body() body: UpdateTenantDto, @CurrentUser() user: AuthUser) {
    return this.tenants.update(user.tenantId, body, user.name);
  }
}
