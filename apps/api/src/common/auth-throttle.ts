import { prisma } from "@wedom/db";

/**
 * Database-backed attempt counters with fixed windows, shared by every API instance.
 * Rows are keyed by the action (`register:email:...`, `login:<ip>:<email>`, `otp:cooldown:...`).
 */

const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;
let lastCleanup = 0;

/** Expired counters are useless; sweep them now and then instead of running a background job. */
async function cleanupStale(now: Date): Promise<void> {
  if (Date.now() - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = Date.now();
  try {
    await prisma.authAttempt.deleteMany({ where: { resetAt: { lte: now } } });
  } catch {
    // A failed sweep must not break the request that triggered it.
  }
}

export async function tooMany(key: string, limit: number): Promise<boolean> {
  const now = new Date();
  await cleanupStale(now);
  const row = await prisma.authAttempt.findUnique({ where: { key } });
  if (!row) return false;
  if (row.resetAt.getTime() <= now.getTime()) {
    await prisma.authAttempt.deleteMany({ where: { key, resetAt: { lte: now } } });
    return false;
  }
  return row.count >= limit;
}

/** Counts one attempt in a fixed window; the first attempt starts the window. */
export async function recordFailure(key: string, windowMs: number): Promise<void> {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowMs);
  const updated = await prisma.authAttempt.updateMany({
    where: { key, resetAt: { gt: now } },
    data: { count: { increment: 1 } },
  });
  if (updated.count === 0) {
    await prisma.authAttempt.upsert({
      where: { key },
      create: { key, count: 1, resetAt },
      update: { count: 1, resetAt },
    });
  }
}

export async function clearAttempts(key: string): Promise<void> {
  await prisma.authAttempt.deleteMany({ where: { key } });
}
