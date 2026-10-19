import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export type CodePurpose = "register" | "login";

/**
 * HMAC key for one-time codes. A dedicated secret is preferred, but JWT_SECRET is already required in
 * production (the buyer portal signs with it), so it stays a safe fallback for existing deployments.
 */
function codeSecret(): string {
  const secret = process.env.AUTH_CODE_SECRET ?? process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") throw new Error("AUTH_CODE_SECRET or JWT_SECRET is required in production");
  return "wedom-demo-only-change-me";
}

export function generateAuthCode(): string {
  return String(randomInt(100000, 1000000));
}

export function hashAuthCode(purpose: CodePurpose, email: string, code: string): string {
  return createHmac("sha256", codeSecret()).update(`${purpose}:${email}:${code}`).digest("hex");
}

export function authCodeMatches(purpose: CodePurpose, email: string, code: string, stored: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(stored)) return false;
  const expected = Buffer.from(hashAuthCode(purpose, email, code), "hex");
  const actual = Buffer.from(stored, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
