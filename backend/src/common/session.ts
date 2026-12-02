import { createHash, randomBytes } from "node:crypto";
import type { Response } from "express";
import { prisma, type Prisma } from "@wedom/db";
import { newId } from "./ids";

/** Cookie and server-side session lifetime. */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_IDLE_MS = 7 * 24 * 60 * 60 * 1000;
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export function sessionCookieName(): string {
  return process.env.NODE_ENV === "production" ? "__Host-samad_session" : "samad_session";
}

/** Only the hash is stored, so a database leak cannot be replayed as a live cookie. */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Tiny cookie parser: the API has no cookie-parser dependency and only needs the session cookie. */
export function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    const name = part.slice(0, separator).trim();
    if (!name) continue;
    const raw = part.slice(separator + 1).trim();
    try {
      cookies[name] = decodeURIComponent(raw);
    } catch {
      cookies[name] = raw;
    }
  }
  return cookies;
}

export function sessionTokenFromCookie(header: string | undefined): string | undefined {
  return parseCookies(header)[sessionCookieName()];
}

export interface SessionMeta {
  ip?: string;
  userAgent?: string;
}

type StaffSessionWithUser = Prisma.StaffSessionGetPayload<{
  include: { user: { include: { employee: true; tenant: { select: { status: true } } } } };
}>;

export async function createStaffSession(userId: string, meta: SessionMeta): Promise<string> {
  const token = newSessionToken();
  await prisma.staffSession.create({
    data: {
      id: newId("ses"),
      userId,
      tokenHash: hashSessionToken(token),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      ip: (meta.ip ?? "").slice(0, 255),
      userAgent: (meta.userAgent ?? "").slice(0, 512),
    },
  });
  return token;
}

/**
 * Loads a live session with its user and employee. Revoked, expired, idle and inactive sessions all look the
 * same to the caller. The role and tenant always come from the database row, never from the cookie.
 */
export async function resolveStaffSession(token: string): Promise<StaffSessionWithUser | null> {
  const session = await prisma.staffSession.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: { user: { include: { employee: true, tenant: { select: { status: true } } } } },
  });
  if (!session || session.revokedAt || !session.user.active) return null;

  const now = Date.now();
  if (session.expiresAt.getTime() <= now) return null;
  if (session.lastSeenAt.getTime() + SESSION_IDLE_MS <= now) return null;

  if (now - session.lastSeenAt.getTime() >= TOUCH_INTERVAL_MS) {
    await prisma.staffSession.updateMany({
      where: { id: session.id, revokedAt: null, lastSeenAt: { lt: new Date(now - TOUCH_INTERVAL_MS) } },
      data: { lastSeenAt: new Date(now) },
    });
  }
  return session;
}

export interface StaffSessionSummary {
  id: string;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
  ip: string;
  userAgent: string;
}

/**
 * Live sessions of one person: not revoked, not expired and not idle, the freshest activity first.
 * The token hash is never selected, so it can not leak through a response.
 */
export async function listLiveStaffSessions(userId: string): Promise<StaffSessionSummary[]> {
  const now = Date.now();
  return prisma.staffSession.findMany({
    where: {
      userId,
      revokedAt: null,
      expiresAt: { gt: new Date(now) },
      lastSeenAt: { gt: new Date(now - SESSION_IDLE_MS) },
    },
    orderBy: { lastSeenAt: "desc" },
    select: { id: true, createdAt: true, lastSeenAt: true, expiresAt: true, ip: true, userAgent: true },
  });
}

export interface TenantStaffSession extends StaffSessionSummary {
  userId: string;
  userName: string;
  userEmail: string;
  userRole: string;
}

/**
 * Live sessions of the whole company with the owner of each one. The token hash is never selected.
 * Only a caller with the right to see the staff list may ask for this.
 */
export async function listTenantStaffSessions(tenantId: string): Promise<TenantStaffSession[]> {
  const now = Date.now();
  const rows = await prisma.staffSession.findMany({
    where: {
      revokedAt: null,
      expiresAt: { gt: new Date(now) },
      lastSeenAt: { gt: new Date(now - SESSION_IDLE_MS) },
      user: { tenantId },
    },
    orderBy: { lastSeenAt: "desc" },
    select: {
      id: true,
      createdAt: true,
      lastSeenAt: true,
      expiresAt: true,
      ip: true,
      userAgent: true,
      user: { select: { id: true, email: true, role: true, employee: { select: { fullName: true } } } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    createdAt: row.createdAt,
    lastSeenAt: row.lastSeenAt,
    expiresAt: row.expiresAt,
    ip: row.ip,
    userAgent: row.userAgent,
    userId: row.user.id,
    userName: row.user.employee?.fullName ?? row.user.email,
    userEmail: row.user.email,
    userRole: row.user.role,
  }));
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_MS,
  };
}

export function setSessionCookie(response: Response, token: string): void {
  response.cookie(sessionCookieName(), token, sessionCookieOptions());
}

export function clearSessionCookie(response: Response): void {
  response.clearCookie(sessionCookieName(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}
