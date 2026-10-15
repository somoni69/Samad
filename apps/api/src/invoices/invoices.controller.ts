import { Body, Controller, Post } from "@nestjs/common";
import { CreateInvoiceDto } from "./create-invoice.dto";
import { InvoicesService } from "./invoices.service";

@Controller("invoices")
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Post()
  create(@Body() body: CreateInvoiceDto) {
    return this.invoices.create(body);
  }
}
