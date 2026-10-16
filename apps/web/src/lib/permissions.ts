"use client";

import { MODULES, canSee, type Role } from "@wedom/shared";
import { useRecords } from "@/lib/records";

export const ACTIONS = [
  { id: "view", label: "Смотреть" },
  { id: "create", label: "Создавать" },
  { id: "edit", label: "Изменять" },
  { id: "liquidate", label: "Ликвидировать" },
  { id: "export", label: "Выгрузка/печать" },
] as const;
export type ActionId = (typeof ACTIONS)[number]["id"];
export type PermissionMatrix = Partial<Record<Role, Record<string, Partial<Record<ActionId, boolean>>>>>;

/** Defaults come from the built-in role table (canSee); a saved matrix overrides single cells. A director always keeps users and modules. */
export function cellOf(matrix: PermissionMatrix, role: Role, key: string, action: ActionId): boolean {
  const saved = matrix[role]?.[key]?.[action];
  if (role === "director" && (key === "users" || key === "modules") && action === "view") return true;
  if (saved !== undefined) return saved;
  return canSee(role, key);
}

export function usePermissions() {
  const records = useRecords<PermissionMatrix>("permissions");
  const matrix = records.items.find((row) => row.key === "matrix")?.data ?? {};
  return {
    matrix,
    ready: records.ready,
    remote: records.remote,
    save: (next: PermissionMatrix) => records.save(next, "matrix"),
    canView: (role: Role, key: string) => cellOf(matrix, role, key, "view"),
    sections: MODULES,
  };
}
