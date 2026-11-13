import { SetMetadata } from "@nestjs/common";
import type { PermissionAction } from "@wedom/shared";

export const PERMISSION_KEY = "wedom:permission";

export interface RequiredPermission {
  /** Module key from the shared MODULES registry, the same one the web matrix edits. */
  module: string;
  action: PermissionAction;
  /** The module whose package must be licensed, when it differs from the one whose rights apply. */
  licence?: string;
}

/** Declares the role right a route needs; several modules mean any one of them grants access. */
export const RequirePermission = (module: string | string[], action: PermissionAction, options: { licence?: string } = {}) =>
  SetMetadata(
    PERMISSION_KEY,
    (Array.isArray(module) ? module : [module]).map((module) => ({ module, action, licence: options.licence })) satisfies RequiredPermission[],
  );
