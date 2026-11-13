import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Response } from "express";
import { jwtSecret } from "../auth/auth.module";
import { parseCookies } from "../common/session";

/**
 * Samad's own administrator is not a member of any customer company. The account lives in the server environment:
 * ADMIN_EMAIL and ADMIN_PASSWORD_HASH (scrypt `salt:hash`, made by `node apps/api/scripts/admin-password.mjs`).
 * The session is a signed httpOnly cookie of its own, never accepted on customer routes and vice versa.
 */
export const ADMIN_SESSION_MS = 12 * 60 * 60 * 1000;

export function adminCookieName(): string {
  return process.env.NODE_ENV === "production" ? "__Host-samad_admin" : "samad_admin";
}

export interface AdminAccount {
  email: string;
  passwordHash: string;
}

/** The configured account, or null when the admin entrance is not set up on this server. */
export function adminAccount(): AdminAccount | null {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const passwordHash = process.env.ADMIN_PASSWORD_HASH?.trim();
  if (!email || !passwordHash || !/^[0-9a-f]{32}:[0-9a-f]{128}$/i.test(passwordHash)) return null;
  return { email, passwordHash };
}

const secret = () => `${jwtSecret()}:admin`;

/** Changing the password changes this, so every cookie issued under the old password stops working. */
const passwordVersion = (passwordHash: string) => createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export function issueAdminToken(account: AdminAccount): string {
  const payload = Buffer.from(
    JSON.stringify({ typ: "admin", sub: account.email, v: passwordVersion(account.passwordHash), exp: Date.now() + ADMIN_SESSION_MS }),
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** The admin email behind a valid cookie, or null: forged, expired, issued for another account or before a password change. */
export function verifyAdminToken(token: string | undefined): string | null {
  const account = adminAccount();
  if (!account || !token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { typ?: string; sub?: string; v?: string; exp?: number };
    if (data.typ !== "admin" || data.sub !== account.email || data.v !== passwordVersion(account.passwordHash)) return null;
    if (typeof data.exp !== "number" || data.exp <= Date.now()) return null;
    return data.sub;
  } catch {
    return null;
  }
}

export function adminTokenFromCookie(header: string | undefined): string | undefined {
  return parseCookies(header)[adminCookieName()];
}

const cookieOptions = () => ({
  httpOnly: true,
  // Strict: the admin panel is never opened from a link on another site, so the cookie never travels with one.
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
});

export function setAdminCookie(response: Response, token: string): void {
  response.cookie(adminCookieName(), token, { ...cookieOptions(), maxAge: ADMIN_SESSION_MS });
}

export function clearAdminCookie(response: Response): void {
  response.clearCookie(adminCookieName(), cookieOptions());
}
