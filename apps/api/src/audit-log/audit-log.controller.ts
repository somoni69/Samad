import { Controller, Get } from "@nestjs/common";
import { AuditLogService } from "./audit-log.service";

@Controller("audit-log")
export class AuditLogController {
  constructor(private readonly service: AuditLogService) {}

  @Get()
  list() {
    return this.service.list();
  }
}
