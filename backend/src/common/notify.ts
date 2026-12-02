import type { Prisma } from "@wedom/db";
import { newSeqId } from "./ids";
import { stamp } from "./ledger";

/**
 * In-app notification targeting. audience entries: "all", "role:<role>" or "user:<userId>".
 * Delivery is only an in-app record; there is no WhatsApp/Telegram/SMS sender anywhere.
 */
export const forRoles = (...roles: string[]) => roles.map((role) => `role:${role}`);

/** "user:<id>" for the active user attached to this employee, if any. */
export async function userOfEmployee(tx: Prisma.TransactionClient, employeeId: string | null | undefined): Promise<string[]> {
  if (!employeeId) return [];
  const user = await tx.user.findFirst({ where: { employeeId, active: true }, select: { id: true } });
  return user ? [`user:${user.id}`] : [];
}

export interface NotifyInput {
  author: string;
  title: string;
  body: string;
  href: string;
  audience: string[];
  critical?: boolean;
  rule?: boolean;
  /** A second notification with the same key is silently skipped (idempotent scans). */
  dedupeKey?: string;
}

/** Returns how many notifications were created (0 when the dedupe key already exists). */
export async function notify(tx: Prisma.TransactionClient, tenantId: string, input: NotifyInput): Promise<number> {
  const result = await tx.notification.createMany({
    data: [
      {
        id: newSeqId("nt"), tenantId, at: stamp(), author: input.author, title: input.title, body: input.body, href: input.href,
        critical: input.critical ?? false, rule: input.rule ?? false, read: false,
        audience: [...new Set(input.audience)], dedupeKey: input.dedupeKey ?? null,
      },
    ],
    skipDuplicates: true,
  });
  return result.count;
}
