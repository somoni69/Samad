import { prisma, type Prisma } from "@wedom/db";
import { newId } from "../common/ids";

/**
 * The journal of Samad's own administrators: who signed in, who changed which company's licence, who added or
 * reset another administrator. It only grows; the panel reads it and cannot change or delete a row.
 * A licence change writes its row in the same transaction as the change, so one never exists without the other.
 */
export type AdminActionKind =
  | "login"
  | "login_code_failed"
  | "logout"
  | "update_licence"
  | "admin_created"
  | "admin_updated"
  | "own_password_changed"
  | "own_two_factor_reset"
  | "errors_resolved"
  | "company_created"
  | "invite_sent"
  | "request_updated";

export interface AdminActionInput {
  adminEmail: string;
  action: AdminActionKind;
  targetType?: "tenant" | "admin" | "request" | "";
  targetId?: string;
  targetLabel?: string;
  details?: string;
  ip?: string;
}

export interface AdminActionRow {
  id: string;
  at: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  details: string;
  ip: string;
}

/** Rows the panel shows. Older ones stay in the database. */
export const ADMIN_ACTIONS_LIMIT = 1000;

const cut = (value: string | undefined, max: number) => (value ?? "").slice(0, max);

type Db = Pick<Prisma.TransactionClient, "adminAction">;

export async function recordAdminAction(entry: AdminActionInput, db: Db = prisma): Promise<void> {
  await db.adminAction.create({
    data: {
      id: newId("aact"),
      adminEmail: cut(entry.adminEmail, 200),
      action: entry.action,
      targetType: entry.targetType ?? "",
      targetId: cut(entry.targetId, 100),
      targetLabel: cut(entry.targetLabel, 200),
      details: cut(entry.details, 1000),
      ip: cut(entry.ip, 64),
    },
  });
}

export async function listAdminActions(): Promise<{ rows: AdminActionRow[]; limit: number }> {
  const rows = await prisma.adminAction.findMany({ orderBy: { at: "desc" }, take: ADMIN_ACTIONS_LIMIT });
  return { rows: rows.map((row) => ({ ...row, at: row.at.toISOString() })), limit: ADMIN_ACTIONS_LIMIT };
}
