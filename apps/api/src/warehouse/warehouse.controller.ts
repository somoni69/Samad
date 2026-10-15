import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { CreateRequisitionDto } from "./requisition.dto";
import { WarehouseService } from "./warehouse.service";

@Controller("warehouse")
export class WarehouseController {
  constructor(private readonly warehouse: WarehouseService) {}

  @Get()
  list() {
    return this.warehouse.list();
  }

  @Post("requisitions")
  addRequisition(@Body() body: CreateRequisitionDto, @CurrentUser() user: AuthUser) {
    return this.warehouse.addRequisition(body, user.name);
  }

  @Post("requisitions/:id/issue")
  @HttpCode(HttpStatus.OK)
  issue(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.warehouse.issueRequisition(id, user.name);
  }

  @Post("requisitions/:id/cancel")
  @HttpCode(HttpStatus.OK)
  cancel(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.warehouse.cancelRequisition(id, user.name);
  }
}
