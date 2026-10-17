import { prisma } from "@wedom/db";
import { MODULES, permissionCell, resolvePermissions, type PermissionAction, type PermissionMatrix, type Role } from "@wedom/shared";

const MODULE_KEYS = MODULES.map((module) => module.key);

/** The role matrix a director saved in «Пользователи и роли»; a missing cell falls back to the built-in role table. */
export async function loadMatrix(tenantId: string): Promise<PermissionMatrix> {
  const row = await prisma.appRecord.findUnique({
    where: { tenantId_kind_key: { tenantId, kind: "permissions", key: "matrix" } },
    select: { data: true },
  });
  return (row?.data ?? {}) as PermissionMatrix;
}

export async function allowedActions(tenantId: string, role: Role): Promise<Record<string, PermissionAction[]>> {
  return resolvePermissions(await loadMatrix(tenantId), role, MODULE_KEYS);
}

export async function may(tenantId: string, role: Role, moduleKey: string, action: PermissionAction): Promise<boolean> {
  return permissionCell(await loadMatrix(tenantId), role, moduleKey, action);
}
