import { Controller, Get, Headers, Ip, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@wedom/db";
import { writeAudit } from "../common/ledger";
import { createStaffSession, parseCookies, setSessionCookie } from "../common/session";
import { Public } from "./public.decorator";

const STATE_COOKIE = "samad_google_state";
const STATE_TTL_MS = 10 * 60 * 1000;
const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo";

interface GoogleState {
  state: string;
  origin: string;
  next: string;
}

interface GoogleTokenResponse {
  access_token?: string;
}

interface GoogleProfile {
  email?: string;
  email_verified?: boolean;
}

function allowedOrigins(): string[] {
  return (process.env.WEB_ORIGIN ?? "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

/** Only an origin already allowed for cookie requests may receive the post-login redirect. */
function resolveOrigin(raw: string | undefined): string {
  const origins = allowedOrigins();
  const candidate = (raw ?? "").trim().replace(/\/+$/, "");
  return origins.includes(candidate) ? candidate : (origins[0] ?? "http://localhost:3000");
}

/** Mirror of the web-side target guard: same-origin CRM routes only, never the auth screens. */
function safeNext(raw: string | undefined): string {
  const value = (raw ?? "").trim();
  if (!value || value.length > 512 || value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) return "/crm";
  if (!(value === "/crm" || value.startsWith("/crm/") || value.startsWith("/crm?") || value.startsWith("/crm#"))) {
    return "/crm";
  }
  const path = value.split(/[?#]/)[0];
  if (path === "/crm/login" || path.startsWith("/crm/login/")) return "/crm";
  if (path === "/crm/register" || path.startsWith("/crm/register/")) return "/crm";
  return value;
}

function googleCredentials(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

function googleRedirectUri(): string | null {
  const configured = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (configured) return configured;
  // The localhost default is a convenience for the demo stand only; production must state its public URL.
  if (process.env.NODE_ENV === "production") return null;
  const port = process.env.API_PORT?.trim() || "4000";
  return `http://localhost:${port}/api/auth/google/callback`;
}

function googleEnabled(): boolean {
  return Boolean(googleCredentials() && googleRedirectUri());
}

function stateCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth/google",
    maxAge: STATE_TTL_MS,
  };
}

function clearStateCookie(response: Response): void {
  response.clearCookie(STATE_COOKIE, {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth/google",
  });
}

function readState(header: string | undefined): GoogleState | null {
  const raw = parseCookies(header)[STATE_COOKIE];
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GoogleState>;
    if (typeof parsed.state !== "string" || typeof parsed.origin !== "string" || typeof parsed.next !== "string") {
      return null;
    }
    return { state: parsed.state, origin: resolveOrigin(parsed.origin), next: safeNext(parsed.next) };
  } catch {
    return null;
  }
}

function stateMatches(expected: string, actual: string): boolean {
  const left = Buffer.from(expected);
  const right = Buffer.from(actual);
  return left.length === right.length && timingSafeEqual(left, right);
}

function loginRedirect(response: Response, origin: string, next: string, reason: string): void {
  const url = new URL("/crm/login", origin);
  url.searchParams.set("google", reason);
  if (next !== "/crm") url.searchParams.set("next", next);
  response.redirect(302, url.toString());
}

async function exchangeCode(
  code: string,
  credentials: { clientId: string; clientSecret: string },
  redirectUri: string,
): Promise<string | null> {
  const response = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      code,
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return null;
  const body = (await response.json().catch(() => null)) as GoogleTokenResponse | null;
  return typeof body?.access_token === "string" && body.access_token ? body.access_token : null;
}

async function fetchGoogleProfile(accessToken: string): Promise<GoogleProfile | null> {
  const response = await fetch(USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return null;
  return (await response.json().catch(() => null)) as GoogleProfile | null;
}

@Controller("auth/google")
export class GoogleAuthController {
  @Public()
  @Get("status")
  status(): { enabled: boolean } {
    return { enabled: googleEnabled() };
  }

  @Public()
  @Get("start")
  start(
    @Query("origin") originRaw: string | undefined,
    @Query("next") nextRaw: string | undefined,
    @Res() response: Response,
  ): void {
    response.setHeader("Cache-Control", "no-store");
    const origin = resolveOrigin(originRaw);
    const next = safeNext(nextRaw);
    const credentials = googleCredentials();
    const redirectUri = googleRedirectUri();
    if (!credentials || !redirectUri) {
      loginRedirect(response, origin, next, "unconfigured");
      return;
    }

    // The state is bound to this browser by an httpOnly cookie and checked again in the callback.
    const state = randomBytes(32).toString("base64url");
    response.cookie(STATE_COOKIE, JSON.stringify({ state, origin, next }), stateCookieOptions());

    const params = new URLSearchParams({
      client_id: credentials.clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid email profile",
      state,
      prompt: "select_account",
      access_type: "online",
    });
    response.redirect(302, `${AUTH_ENDPOINT}?${params.toString()}`);
  }

  @Public()
  @Get("callback")
  async callback(
    @Query("code") code: string | undefined,
    @Query("state") state: string | undefined,
    @Query("error") error: string | undefined,
    @Headers("cookie") cookie: string | undefined,
    @Headers("user-agent") userAgent: string | undefined,
    @Ip() ip: string,
    @Res() response: Response,
  ): Promise<void> {
    response.setHeader("Cache-Control", "no-store");
    const stored = readState(cookie);
    clearStateCookie(response);

    const origin = resolveOrigin(stored?.origin);
    const next = safeNext(stored?.next);
    const credentials = googleCredentials();
    const redirectUri = googleRedirectUri();

    if (!credentials || !redirectUri) {
      loginRedirect(response, origin, next, "unconfigured");
      return;
    }
    if (error) {
      loginRedirect(response, origin, next, error === "access_denied" ? "denied" : "failed");
      return;
    }
    if (!code || !state || !stored || !stateMatches(stored.state, state)) {
      loginRedirect(response, origin, next, "failed");
      return;
    }

    try {
      const accessToken = await exchangeCode(code, credentials, redirectUri);
      if (!accessToken) {
        loginRedirect(response, origin, next, "failed");
        return;
      }
      const profile = await fetchGoogleProfile(accessToken);
      const email = (profile?.email ?? "").trim().toLowerCase();
      if (!email || profile?.email_verified !== true) {
        loginRedirect(response, origin, next, "no_email");
        return;
      }

      const user = await prisma.user.findUnique({
        where: { email },
        include: { employee: true },
      });
      if (!user || !user.active || !user.emailVerified) {
        loginRedirect(response, origin, next, "no_account");
        return;
      }

      await writeAudit(prisma, user.tenantId, user.employee.fullName, "sign_in_google", "user", user.id, null);
      setSessionCookie(response, await createStaffSession(user.id, { ip, userAgent }));
      response.redirect(302, new URL(next, origin).toString());
    } catch {
      // The browser only ever sees a generic reason: no tokens, codes or account details in the URL.
      loginRedirect(response, origin, next, "failed");
    }
  }
}
