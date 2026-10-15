// Thin client for the WeDom API (Stage B). Every call may fail: callers must fall back to demoStore.
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api").replace(/\/+$/, "");
const TOKEN_KEY = "wedom.token";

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

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 4000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = { ...(init.headers as Record<string, string> | undefined) };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (init.body) headers["Content-Type"] = "application/json";
    const response = await fetch(`${API_URL}${path}`, { ...init, headers, signal: controller.signal });
    if (!response.ok) throw new Error(`API ${response.status}`);
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export interface ApiProfile {
  id: string;
  name: string;
  email: string;
  role: string;
}

export async function apiHealthy(): Promise<boolean> {
  try {
    const health = await request<{ ok?: boolean; db?: boolean }>("/health", {}, 1500);
    return health.ok === true && health.db === true;
  } catch {
    return false;
  }
}

export function apiLogin(email: string): Promise<{ token: string; user: ApiProfile }> {
  return request("/auth/login", { method: "POST", body: JSON.stringify({ email }) });
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>(path);
}

export function apiPost<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: "POST", body: JSON.stringify(body) });
}
