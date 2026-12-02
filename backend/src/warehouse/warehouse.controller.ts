import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { CreateRequisitionDto } from "./requisition.dto";
import { CreateStockDto, UpdateStockDto } from "./stock.dto";
import { UpdateRequisitionDto } from "./update-requisition.dto";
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

  @Patch("requisitions/:id")
  @RequirePermission("requisitions", "edit")
  updateRequisition(@Param("id") id: string, @Body() body: UpdateRequisitionDto, @CurrentUser() user: AuthUser) {
    return this.warehouse.updateRequisition(user.tenantId, id, body, user.name);
  }

  @Delete("requisitions/:id")
  @RequirePermission("requisitions", "edit")
  removeRequisition(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.warehouse.removeRequisition(user.tenantId, id, user.name);
  }

  @Post("stocks")
  @RequirePermission("warehouse", "create")
  addStock(@Body() body: CreateStockDto, @CurrentUser() user: AuthUser) {
    return this.warehouse.addStock(user.tenantId, body, user.name);
  }

  @Patch("stocks/:id")
  @RequirePermission("warehouse", "edit")
  updateStock(@Param("id") id: string, @Body() body: UpdateStockDto, @CurrentUser() user: AuthUser) {
    return this.warehouse.updateStock(user.tenantId, id, body, user.name);
  }

  @Delete("stocks/:id")
  @RequirePermission("warehouse", "edit")
  removeStock(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.warehouse.removeStock(user.tenantId, id, user.name);
  }
}
