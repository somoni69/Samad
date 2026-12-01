import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Response } from "express";
import { prisma } from "@wedom/db";
import { jwtSecret } from "../auth/auth.module";
import { parseCookies } from "../common/session";

/**
 * Samad's own administrators are not members of any customer company. They live in the PlatformAdmin table.
 * The owner is the account of the server environment: ADMIN_EMAIL and ADMIN_PASSWORD_HASH (scrypt `salt:hash`,
 * made by `node apps/api/scripts/admin-password.mjs`); its password is read from the environment on every sign-in,
 * so it can always be replaced on the server even when the panel is unreachable. Only the owner adds, disables and
 * resets the other administrators. Every account signs in with a password and a code from an authenticator app.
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

/** The owner account of the environment, or null when the admin entrance is not set up on this server. */
export function adminAccount(): AdminAccount | null {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const passwordHash = process.env.ADMIN_PASSWORD_HASH?.trim();
  if (!email || !passwordHash || !/^[0-9a-f]{32}:[0-9a-f]{128}$/i.test(passwordHash)) return null;
  return { email, passwordHash };
}

/** "admin" sees the whole panel; "manager" handles connection requests only. The owner is always "admin". */
export type AdminRole = "admin" | "manager";

export const ADMIN_ROLES: AdminRole[] = ["admin", "manager"];

export interface AdminIdentity {
  id: string;
  email: string;
  name: string;
  owner: boolean;
  role: AdminRole;
}

interface AdminRow {
  id: string;
  email: string;
  name: string;
  passwordHash: string | null;
  sessionVersion: number;
  active: boolean;
}

/** The hash a password is checked against: the environment's for the owner, the row's for everybody else. */
export function passwordHashOf(row: Pick<AdminRow, "email" | "passwordHash">): string | null {
  const owner = adminAccount();
  return owner && owner.email === row.email ? owner.passwordHash : row.passwordHash;
}

const secret = () => `${jwtSecret()}:admin`;

/** Changes with the password and with every reset, so cookies issued before stop working. */
function sessionStamp(row: AdminRow): string {
  return createHash("sha256").update(`${passwordHashOf(row) ?? ""}:${row.sessionVersion}`).digest("hex").slice(0, 16);
}

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export function issueAdminToken(row: AdminRow): string {
  const payload = Buffer.from(JSON.stringify({ typ: "admin", sub: row.id, v: sessionStamp(row), exp: Date.now() + ADMIN_SESSION_MS })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/**
 * The administrator behind a valid cookie, or null: forged, expired, of a disabled or removed account, or issued
 * before a password or second-factor reset. The row is read on every request, so disabling works at once.
 */
export async function verifyAdminToken(token: string | undefined): Promise<AdminIdentity | null> {
  const owner = adminAccount();
  if (!owner || !token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  let data: { typ?: string; sub?: string; v?: string; exp?: number };
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (data.typ !== "admin" || typeof data.sub !== "string") return null;
  if (typeof data.exp !== "number" || data.exp <= Date.now()) return null;
  const row = await prisma.platformAdmin.findUnique({ where: { id: data.sub } });
  if (!row || !row.active || data.v !== sessionStamp(row)) return null;
  const isOwner = row.email === owner.email;
  return { id: row.id, email: row.email, name: row.name, owner: isOwner, role: isOwner || row.role !== "manager" ? "admin" : "manager" };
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
