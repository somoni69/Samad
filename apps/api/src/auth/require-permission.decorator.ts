import { SetMetadata } from "@nestjs/common";
import type { PermissionAction } from "@wedom/shared";

export const PERMISSION_KEY = "wedom:permission";

export interface RequiredPermission {
  /** Module key from the shared MODULES registry, the same one the web matrix edits. */
  module: string;
  action: PermissionAction;
}

/** Declares the role right a route needs; enforced by PermissionsGuard. */
export const RequirePermission = (module: string, action: PermissionAction) =>
  SetMetadata(PERMISSION_KEY, { module, action } satisfies RequiredPermission);
