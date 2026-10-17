import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { CreateRequisitionDto } from "./requisition.dto";
import { WarehouseService } from "./warehouse.service";

@Controller("warehouse")
export class WarehouseController {
  constructor(private readonly warehouse: WarehouseService) {}

  @Get()
  @RequirePermission("warehouse", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.warehouse.list(user.tenantId);
  }

  @Post("requisitions")
  @RequirePermission("requisitions", "create")
  addRequisition(@Body() body: CreateRequisitionDto, @CurrentUser() user: AuthUser) {
    return this.warehouse.addRequisition(user.tenantId, body, user.name);
  }

  @Post("requisitions/:id/issue")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("requisitions", "edit")
  issue(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.warehouse.issueRequisition(user.tenantId, id, user.name);
  }

  @Post("requisitions/:id/cancel")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("requisitions", "edit")
  cancel(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.warehouse.cancelRequisition(user.tenantId, id, user.name);
  }
}
