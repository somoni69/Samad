import { prisma } from "@wedom/db";
import { MODULES, permissionCell, resolvePermissions, type PermissionAction, type PermissionMatrix, type Role } from "@wedom/shared";

const MODULE_KEYS = MODULES.map((module) => module.key);

/**
 * The role matrix is read on every guarded request, so it is cached in the process for half a minute.
 * A permission change by a director therefore applies within 30 seconds; invalidateMatrix() applies it at once.
 */
const MATRIX_TTL_MS = 30 * 1000;
const matrixCache = new Map<string, { matrix: PermissionMatrix; expiresAt: number }>();

/** The role matrix a director saved in «Пользователи и роли»; a missing cell falls back to the built-in role table. */
export async function loadMatrix(tenantId: string): Promise<PermissionMatrix> {
  const cached = matrixCache.get(tenantId);
  const now = Date.now();
  if (cached && cached.expiresAt > now) return cached.matrix;

  const row = await prisma.appRecord.findUnique({
    where: { tenantId_kind_key: { tenantId, kind: "permissions", key: "matrix" } },
    select: { data: true },
  });
  const matrix = (row?.data ?? {}) as PermissionMatrix;
  matrixCache.set(tenantId, { matrix, expiresAt: now + MATRIX_TTL_MS });
  return matrix;
}

/** Drops the cached matrix of one tenant so the next check reads the saved one. */
export function invalidateMatrix(tenantId: string): void {
  matrixCache.delete(tenantId);
}

export async function allowedActions(tenantId: string, role: Role): Promise<Record<string, PermissionAction[]>> {
  return resolvePermissions(await loadMatrix(tenantId), role, MODULE_KEYS);
}

export async function may(tenantId: string, role: Role, moduleKey: string, action: PermissionAction): Promise<boolean> {
  return permissionCell(await loadMatrix(tenantId), role, moduleKey, action);
}
