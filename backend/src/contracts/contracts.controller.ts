import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { CreateContractDto } from "./create-contract.dto";
import { RefundContractDto } from "./refund-contract.dto";
import { ReissueContractDto } from "./reissue-contract.dto";
import { TerminateContractDto } from "./terminate-contract.dto";
import { ContractsService } from "./contracts.service";

@Controller("contracts")
export class ContractsController {
  constructor(private readonly contracts: ContractsService) {}

  @Get()
  @RequirePermission("contracts", "view")
  list(@CurrentUser() user: AuthUser) {
    return this.contracts.list(user.tenantId);
  }

  @Post()
  @RequirePermission("contracts", "create")
  create(@Body() body: CreateContractDto, @CurrentUser() user: AuthUser) {
    return this.contracts.create(user.tenantId, body, user.name);
  }

  @Get(":id")
  @RequirePermission("contracts", "view")
  get(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.contracts.get(user.tenantId, id);
  }

  @Post(":id/terminate")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("contracts", "liquidate")
  terminate(@Param("id") id: string, @Body() body: TerminateContractDto, @CurrentUser() user: AuthUser) {
    return this.contracts.terminate(user.tenantId, id, body.reason, user.name);
  }

  /** Переоформление: the buyer moves to another unit; the old contract closes and its paid money moves to a new one. */
  @Post(":id/reissue")
  @RequirePermission("contracts", "liquidate")
  reissue(@Param("id") id: string, @Body() body: ReissueContractDto, @CurrentUser() user: AuthUser) {
    return this.contracts.reissue(user.tenantId, id, body, user.name);
  }

  /** Возврат покупателю: money of a terminated contract leaves the chosen account as a refund cash order. */
  @Post(":id/refund")
  @RequirePermission("contracts", "liquidate")
  refund(@Param("id") id: string, @Body() body: RefundContractDto, @CurrentUser() user: AuthUser) {
    return this.contracts.refund(user.tenantId, id, body, user.name);
  }
}
