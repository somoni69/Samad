// Thin client for the WeEstate API. Every call may fail: callers must show the server's reason
// instead of applying the change locally and pretending it was saved.
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api").replace(/\/+$/, "");
const TOKEN_KEY = "wedom.token";

/** A refused request with the message the API returned, ready to be shown to the user. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

let memoryToken: string | null = null;

export function getToken(): string | null {
  if (memoryToken) return memoryToken;
  if (typeof window === "undefined") return null;
  try {
    memoryToken = window.sessionStorage.getItem(TOKEN_KEY);
  } catch {
    memoryToken = null;
  }
  return memoryToken;
}

export function setToken(token: string | null): void {
  memoryToken = token;
  if (typeof window === "undefined") return;
  try {
    if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
    else window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // storage unavailable: the in-memory token is enough
  }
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
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (init.body) headers["Content-Type"] = "application/json";
    const response = await fetch(`${API_URL}${path}`, { ...init, headers, signal: controller.signal });
    if (!response.ok) throw new ApiError(response.status, errorReason(await response.json().catch(() => null), response.status));
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(0, "Сервер недоступен. Проверьте, запущен ли API.");
  } finally {
    clearTimeout(timer);
  }
}

export type PermissionMap = Record<string, string[]>;

export interface ApiProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  permissions?: PermissionMap;
}

export async function apiHealthy(): Promise<boolean> {
  try {
    const health = await request<{ ok?: boolean; db?: boolean }>("/health", {}, 1500);
    return health.ok === true && health.db === true;
  } catch {
    return false;
  }
}

export function apiLogin(email: string, password: string): Promise<{ token: string; user: ApiProfile }> {
  return request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
}

export function apiMe(): Promise<ApiProfile> {
  return request("/auth/me");
}

export function apiChangePassword(current: string, next: string): Promise<{ ok: boolean }> {
  return request("/auth/password", { method: "POST", body: JSON.stringify({ current, next }) });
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

/** The reason behind any failed call, in one user-facing sentence. */
export function reasonOf(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return "Не удалось выполнить операцию";
}

/** A refused or expired session drops the token so the next render asks for sign-in again. */
export function isSessionError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}
