import { Body, Controller, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { LiquidateDto } from "../common/liquidate.dto";
import { CreateInvoiceDto } from "./create-invoice.dto";
import { InvoicesService } from "./invoices.service";

@Controller("invoices")
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Post()
  create(@Body() body: CreateInvoiceDto) {
    return this.invoices.create(body);
  }

  @Post(":id/liquidate")
  @HttpCode(HttpStatus.OK)
  liquidate(@Param("id") id: string, @Body() body: LiquidateDto, @CurrentUser() user: AuthUser) {
    return this.invoices.liquidate(id, body.reason, user.name);
  }
}
