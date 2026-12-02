import { CanActivate, ExecutionContext, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import type { AuthUser } from "../auth/auth-user";
import { may } from "../common/permissions";

/** Which module owns a printable form: printing it is an export of that module's data. */
const MODULE_OF_KIND: Record<string, string> = {
  contract: "contracts",
  reconciliation: "payables",
  cash: "cashbox",
  payroll: "payroll",
  receipt: "housing",
  requisition: "requisitions",
  invoice: "invoices",
  payment: "income",
  refund: "contracts",
};

/**
 * The document kind is a route parameter, so the required right cannot be a static @RequirePermission decorator;
 * this guard resolves it per request against the same saved role matrix.
 */
@Injectable()
export class DocumentExportGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ params: { kind?: string }; user?: AuthUser }>();
    const user = request.user;
    if (!user) throw new UnauthorizedException("Сначала войдите в систему");
    const moduleKey = MODULE_OF_KIND[request.params.kind ?? ""];
    if (!moduleKey) throw new NotFoundException("Неизвестный вид документа");
    if (!(await may(user.tenantId, user.role, moduleKey, "export"))) {
      throw new ForbiddenException("Недостаточно прав для этого действия");
    }
    return true;
  }
}
