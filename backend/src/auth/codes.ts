import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { isConsoleMail } from "../common/mailer";

export type CodePurpose = "register" | "login" | "invite" | "sms_login";

/** Lifetime of an e-mailed one-time code (admin flows); SMS sign-in codes live shorter, see auth.service. */
export const CODE_TTL_MS = 15 * 60 * 1000;

/**
 * HMAC key for one-time codes. A dedicated secret is preferred, but JWT_SECRET is already required in
 * production (the buyer portal signs with it), so it stays a safe fallback for existing deployments.
 */
function codeSecret(): string {
  // `||` and not `??`: an empty AUTH_CODE_SECRET must fall through to JWT_SECRET. With `??` the empty
  // string would win, the key would stay empty and production would throw on every one-time code.
  const secret = process.env.AUTH_CODE_SECRET || process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") throw new Error("AUTH_CODE_SECRET or JWT_SECRET is required in production");
  return "wedom-dev-only-change-me";
}

export function generateAuthCode(): string {
  return String(randomInt(100000, 1000000));
}

export function hashAuthCode(purpose: CodePurpose, target: string, code: string): string {
  return createHmac("sha256", codeSecret()).update(`${purpose}:${target}:${code}`).digest("hex");
}

export function authCodeMatches(purpose: CodePurpose, target: string, code: string, stored: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(stored)) return false;
  const expected = Buffer.from(hashAuthCode(purpose, target, code), "hex");
  const actual = Buffer.from(stored, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** A local stand with console mail has no inbox to read, so the code is echoed in development only. */
export function devCodeFor(code: string): string | undefined {
  if (process.env.NODE_ENV !== "production" && isConsoleMail()) return code;
  return undefined;
}
