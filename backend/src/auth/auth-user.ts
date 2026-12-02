import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { Role } from "@wedom/shared";

export interface AuthUser {
  id: string;
  tenantId: string;
  /** Filled by the session guard so profile helpers need no second lookup. */
  employeeId?: string;
  name: string;
  email: string;
  role: Role;
  /** The current cookie session, used to keep it alive when other sessions are revoked. */
  sessionId?: string;
}

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest<{ user: AuthUser }>().user;
});
