import { Body, Controller, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { LiquidateDto } from "../common/liquidate.dto";
import { CreateInvoiceDto } from "./create-invoice.dto";
import { UpdateInvoiceDto } from "./update-invoice.dto";
import { InvoicesService } from "./invoices.service";

@Controller("invoices")
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Post()
  @RequirePermission("invoices", "create")
  create(@Body() body: CreateInvoiceDto, @CurrentUser() user: AuthUser) {
    return this.invoices.create(user.tenantId, body, user.name);
  }

  @Post(":id/liquidate")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("invoices", "liquidate")
  liquidate(@Param("id") id: string, @Body() body: LiquidateDto, @CurrentUser() user: AuthUser) {
    return this.invoices.liquidate(user.tenantId, id, body.reason, user.name);
  }

  @Patch(":id")
  @RequirePermission("invoices", "edit")
  update(@Param("id") id: string, @Body() body: UpdateInvoiceDto, @CurrentUser() user: AuthUser) {
    return this.invoices.updateMeta(user.tenantId, id, body, user.name);
  }
}
