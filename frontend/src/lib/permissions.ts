"use client";

import {
  MODULES,
  PERMISSION_ACTIONS,
  permissionCell,
  type PermissionAction,
  type PermissionMatrix,
  type Role,
} from "@wedom/shared";
import { useSyncExternalStore } from "react";
import { serverPermissions, sliceVersion, subscribeSlice } from "@/lib/api-sync";
import { useRecords } from "@/lib/records";
import { useAppState } from "@/lib/app-state";

const ACTION_LABEL: Record<PermissionAction, string> = {
  view: "Смотреть",
  create: "Создавать",
  edit: "Изменять",
  liquidate: "Ликвидировать",
  export: "Выгрузка/печать",
};

export const ACTIONS = PERMISSION_ACTIONS.map((id) => ({ id, label: ACTION_LABEL[id] }));
export type ActionId = PermissionAction;
export type { PermissionMatrix };

/** Cell resolver shared with the API guard: a saved flag wins over the built-in role table. */
export const cellOf = permissionCell;

export function usePermissions() {
  const records = useRecords<PermissionMatrix>("permissions");
  // Re-renders when a session starts or its rights are re-read after the matrix is saved.
  useSyncExternalStore(subscribeSlice, sliceVersion, sliceVersion);
  const matrix = records.items.find((row) => row.key === "matrix")?.data ?? {};
  // With a live session the server is the authority: it resolves the same matrix, but the browser copy may be stale.
  const server = serverPermissions();

  const can = (role: Role, key: string, action: PermissionAction) =>
    server ? (server[key]?.includes(action) ?? false) : permissionCell(matrix, role, key, action);

  return {
    matrix,
    ready: records.ready,
    remote: records.remote,
    fromServer: server !== null,
    save: (next: PermissionMatrix) => records.save(next, "matrix"),
    can,
    canView: (role: Role, key: string) => can(role, key, "view"),
    sections: MODULES,
  };
}

/** Rights of the signed-in user on one screen: what its buttons may offer. */
export function useCan(moduleKey: string) {
  const { can } = usePermissions();
  const role = useAppState().role;
  return {
    view: can(role, moduleKey, "view"),
    create: can(role, moduleKey, "create"),
    edit: can(role, moduleKey, "edit"),
    liquidate: can(role, moduleKey, "liquidate"),
    export: can(role, moduleKey, "export"),
  };
}
