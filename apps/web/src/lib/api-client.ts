// Thin client for the Samad API. The staff session lives in an httpOnly cookie, so no token is ever
// readable from JavaScript. Every call may fail: callers must show the server's reason instead of
// applying the change locally and pretending it was saved.
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api").replace(/\/+$/, "");

/** A refused request with the message the API returned, ready to be shown to the user. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

let sessionActive = false;
let sessionChecked = false;

/** True once this tab has seen a valid session cookie (set by /auth/me or a successful sign-in). */
export function hasSession(): boolean {
  return sessionActive;
}

export function sessionKnown(): boolean {
  return sessionChecked;
}

export function markSession(active: boolean): void {
  const ended = sessionActive && !active;
  sessionActive = active;
  sessionChecked = true;
  if (ended && typeof window !== "undefined") window.dispatchEvent(new Event("samad:session-ended"));
}

/** The user-facing reason behind a refused response body. Exported for the buyer portal, which uses its own token. */
export function errorReason(body: unknown, status: number): string {
  const message = (body as { message?: unknown } | null)?.message;
  if (typeof message === "string" && message.trim()) return message;
  if (Array.isArray(message)) {
    const text = message.filter((item): item is string => typeof item === "string").join("; ");
    if (text) return text;
  }
  if (status === 401) return "Сессия истекла: войдите заново";
  if (status === 403) return "Недостаточно прав";
  if (status === 429) return "Слишком много попыток. Повторите позже.";
  return `Сервер отклонил запрос (${status})`;
}

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 10_000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = { ...(init.headers as Record<string, string> | undefined) };
    if (init.body) headers["Content-Type"] = "application/json";
    const response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers,
      credentials: "include",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      if (response.status === 401) markSession(false);
      throw new ApiError(response.status, errorReason(await response.json().catch(() => null), response.status));
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(0, "Сервер недоступен. Проверьте, запущен ли API.");
  } finally {
    clearTimeout(timer);
  }
}

export type PermissionMap = Record<string, string[]>;

export interface ApiTenant {
  id: string;
  name: string;
  inn: string;
  city: string;
  baseCurrency: "TJS";
  secondaryCurrency: "USD";
  tariffPerUnit: number;
  minAnnualFee: number;
  /** "blocked" never reaches a signed-in screen: the API refuses the session first. */
  status: "active" | "blocked";
}

export interface ApiUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface ApiProfile extends ApiUser {
  permissions?: PermissionMap;
  tenant?: ApiTenant;
  employee?: { id: string; position: string; department: string; phone: string };
  modules?: Record<string, boolean>;
  /** Packages and seats Samad sold to this company, with the seats already taken. */
  licence?: { packages: import("@wedom/shared").PackageId[]; seatLimit: number | null; seatsUsed: number };
  /** True for Samad's own staff: the profile menu then links to the admin panel. */
  platformAdmin?: boolean;
}

export interface AuthResult {
  user: ApiUser;
  tenant?: ApiTenant;
}

export interface AuthCodeResult {
  ok: true;
  email?: string;
  /** Present only on a local stand whose mail is printed to the API console. Never sent in production. */
  devCode?: string;
}

export async function apiHealthy(): Promise<boolean> {
  try {
    const health = await request<{ ok?: boolean; db?: boolean }>("/health", {}, 1500);
    return health.ok === true && health.db === true;
  } catch {
    return false;
  }
}

export async function apiLogin(email: string, password: string): Promise<AuthResult> {
  const result = await request<AuthResult>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
  markSession(true);
  return result;
}

export async function apiMe(): Promise<ApiProfile> {
  const profile = await request<ApiProfile>("/auth/me");
  markSession(true);
  return profile;
}

export async function apiLogout(): Promise<{ ok: boolean }> {
  try {
    return await request<{ ok: boolean }>("/auth/logout", { method: "POST", body: "{}" });
  } finally {
    markSession(false);
  }
}

export function apiRegisterStart(input: { name: string; company: string; email: string; password: string }): Promise<AuthCodeResult> {
  return request("/auth/register/start", { method: "POST", body: JSON.stringify(input) });
}

export async function apiRegisterVerify(email: string, code: string): Promise<AuthResult> {
  const result = await request<AuthResult>("/auth/register/verify", { method: "POST", body: JSON.stringify({ email, code }) });
  markSession(true);
  return result;
}

export function apiOtpRequest(email: string): Promise<AuthCodeResult> {
  return request("/auth/otp/request", { method: "POST", body: JSON.stringify({ email }) });
}

export async function apiOtpVerify(email: string, code: string): Promise<AuthResult> {
  const result = await request<AuthResult>("/auth/otp/verify", { method: "POST", body: JSON.stringify({ email, code }) });
  markSession(true);
  return result;
}

export function apiChangePassword(current: string, next: string): Promise<{ ok: boolean }> {
  return request("/auth/password", { method: "POST", body: JSON.stringify({ current, next }) });
}

/** Google sign-in only appears when the API has both OAuth credentials and a redirect URI. */
export function apiGoogleStatus(): Promise<{ enabled: boolean }> {
  return request("/auth/google/status", {}, 4_000);
}

/** One live staff session: where it runs, when it was last seen and whether it is this browser. */
export interface ApiSession {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  ip: string;
  userAgent: string;
  current: boolean;
  /** Present in the company-wide list: who owns the session. */
  userId?: string;
  userName?: string;
  userEmail?: string;
  userRole?: string;
}

/** The company card: the fields a director may correct after registration. */
export interface TenantPatch {
  name?: string;
  inn?: string;
  city?: string;
  tariffPerUnit?: number;
  minAnnualFee?: number;
}

export function apiUpdateTenant(patch: TenantPatch): Promise<{ ok: boolean; tenant: ApiTenant }> {
  return request("/tenants/me", { method: "PATCH", body: JSON.stringify(patch) });
}

export function apiSessions(): Promise<{ sessions: ApiSession[] }> {
  return request("/auth/sessions");
}

/** The live sessions of the whole company; only a director may ask for this. */
export function apiCompanySessions(): Promise<{ sessions: ApiSession[] }> {
  return request("/auth/company/sessions");
}

/** Ends every other session of the signed-in person and keeps this browser. */
export function apiRevokeOtherSessions(): Promise<{ ok: boolean; revoked: number }> {
  return request("/auth/sessions/revoke-others", { method: "POST", body: "{}" });
}

/** Ends one session of the signed-in person. The current browser ends through /auth/logout. */
export function apiRevokeSession(id: string): Promise<{ ok: boolean }> {
  return request(`/auth/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** A new code for a registration that is already waiting for confirmation. */
export function apiRegisterResend(email: string): Promise<AuthCodeResult> {
  return request("/auth/register/resend", { method: "POST", body: JSON.stringify({ email }) });
}

/** Asks the API to send a one-time setup code to a member of staff. */
export function apiInviteUser(id: string): Promise<AuthCodeResult> {
  return request(`/users/${encodeURIComponent(id)}/invite`, { method: "POST", body: "{}" });
}

/** The invited person sets their own password with the code from the letter. */
export function apiInviteVerify(email: string, code: string, password: string): Promise<AuthResult> {
  const result = request<AuthResult>("/auth/invite/verify", {
    method: "POST",
    body: JSON.stringify({ email, code, password }),
  });
  return result.then((value) => {
    markSession(true);
    return value;
  });
}

/** A full-page navigation: the callback must set the httpOnly session cookie on the API origin. */
export function googleStartUrl(next: string): string {
  const params = new URLSearchParams({ next, origin: window.location.origin });
  return `${API_URL}/auth/google/start?${params.toString()}`;
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>(path);
}

export function apiPost<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: "POST", body: JSON.stringify(body) });
}

export function apiPut<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: "PUT", body: JSON.stringify(body) });
}

export function apiPatch<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: "PATCH", body: JSON.stringify(body) });
}

export function apiDelete<T>(path: string): Promise<T> {
  return request<T>(path, { method: "DELETE" });
}

/** The reason behind any failed call, in one user-facing sentence. */
export function reasonOf(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return "Не удалось выполнить операцию";
}

/** A refused or expired session drops the session flag so the next render asks for sign-in again. */
export function isSessionError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}
