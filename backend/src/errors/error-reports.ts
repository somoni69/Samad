import { createHash } from "node:crypto";
import { prisma } from "@wedom/db";
import { newSeqId } from "../common/ids";

/**
 * Failures land in one table that Samad's staff read in the admin panel. No outside service: stack traces and page
 * addresses of customers stay on this server.
 */
export interface ErrorInput {
  source: "api" | "web";
  message: string;
  stack?: string;
  path?: string;
  tenantId?: string | null;
  userEmail?: string | null;
  userAgent?: string;
}

const MAX_MESSAGE = 500;
const MAX_STACK = 6000;
const KEEP_DAYS = 30;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
let lastCleanup = 0;

/** Ids, numbers and quoted values differ between two occurrences of one failure; the shape of the text does not. */
function normalise(text: string): string {
  return text
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<id>")
    .replace(/\d+/g, "<n>")
    .slice(0, 300);
}

/** The first line of the stack that points into code: where it broke. */
function topFrame(stack: string): string {
  const frame = stack.split("\n").find((line) => /^\s*at\s/.test(line)) ?? "";
  // Built chunks are renamed on every release; the function name is what survives.
  return frame.replace(/\(.*\)/, "").replace(/https?:\S+/g, "").trim();
}

export function fingerprintOf(input: Pick<ErrorInput, "source" | "message" | "stack">): string {
  return createHash("sha256").update(`${input.source}|${normalise(input.message)}|${normalise(topFrame(input.stack ?? ""))}`).digest("hex").slice(0, 32);
}

/** The query string can carry a search term or a phone number: only the path is kept. */
export function pathOnly(value: string | undefined): string {
  if (!value) return "";
  return value.replace(/^https?:\/\/[^/]+/i, "").replace(/[?#].*$/, "").slice(0, 300);
}

/**
 * Stores a failure, or counts one more occurrence of a known one (which also reopens it if it was marked resolved).
 * Returns the row id to show the user as a reference. Never throws: reporting a failure must not cause another.
 */
export async function recordError(input: ErrorInput): Promise<string | null> {
  try {
    const now = new Date();
    const fingerprint = fingerprintOf(input);
    const data = {
      message: input.message.slice(0, MAX_MESSAGE) || "(без текста)",
      stack: (input.stack ?? "").slice(0, MAX_STACK),
      path: pathOnly(input.path),
      tenantId: input.tenantId ?? null,
      userEmail: input.userEmail ?? null,
      userAgent: (input.userAgent ?? "").slice(0, 300),
    };
    const row = await prisma.errorReport.upsert({
      where: { fingerprint },
      create: { id: newSeqId("err"), source: input.source, fingerprint, ...data },
      update: { ...data, count: { increment: 1 }, lastSeenAt: now, resolvedAt: null },
      select: { id: true },
    });
    if (now.getTime() - lastCleanup > CLEANUP_INTERVAL_MS) {
      lastCleanup = now.getTime();
      await prisma.errorReport.deleteMany({ where: { lastSeenAt: { lt: new Date(now.getTime() - KEEP_DAYS * 86400000) } } });
    }
    return row.id;
  } catch {
    return null;
  }
}
