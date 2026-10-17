import { canSee } from "./modules";
import type { Role } from "./types";

export const PERMISSION_ACTIONS = ["view", "create", "edit", "liquidate", "export"] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

/** Saved role rights: role -> module key -> action -> flag. A missing cell falls back to the built-in role table. */
export type PermissionMatrix = Partial<Record<Role, Record<string, Partial<Record<PermissionAction, boolean>>>>>;

/** Roles that may cancel posted documents by default; the matrix can change this per module. */
const LIQUIDATE_ROLES: Role[] = ["director", "accountant"];

function defaultCell(role: Role, key: string, action: PermissionAction): boolean {
  if (!canSee(role, key)) return false;
  if (action === "liquidate") return LIQUIDATE_ROLES.includes(role);
  return true;
}

/** A director always keeps the users and modules screens; otherwise a saved cell wins over the role default. */
export function permissionCell(matrix: PermissionMatrix, role: Role, key: string, action: PermissionAction): boolean {
  if (role === "director" && (key === "users" || key === "modules") && action === "view") return true;
  const saved = matrix[role]?.[key]?.[action];
  return saved === undefined ? defaultCell(role, key, action) : saved;
}

/** Effective rights of one role: module key -> allowed actions. Shared by the API guard and the web UI. */
export function resolvePermissions(matrix: PermissionMatrix, role: Role, keys: string[]): Record<string, PermissionAction[]> {
  const result: Record<string, PermissionAction[]> = {};
  for (const key of keys) {
    const allowed = PERMISSION_ACTIONS.filter((action) => permissionCell(matrix, role, key, action));
    if (allowed.length > 0) result[key] = allowed;
  }
  return result;
}
