import { API_URL } from "@/lib/api-client";

/**
 * Tells Samad's server that a screen broke (POST /api/errors/client), so the failure is seen in the admin panel
 * without the user having to describe it. Returns the reference number to show on the error screen, or null when
 * the report did not get through (API down, static demo without an API): reporting never throws and never blocks.
 */
/** One request per distinct failure; a second caller gets the same answer (the reference), not a second request. */
const sent = new Map<string, Promise<string | null>>();
/** A render loop must not turn into hundreds of requests. */
const MAX_PER_PAGE = 5;

/** Browser noise that is not a defect of the application. */
const IGNORED = [/ResizeObserver loop/i, /^Script error\.?$/i, /Load failed/i, /Failed to fetch/i, /NetworkError/i, /AbortError/i, /ChunkLoadError/i, /Loading chunk/i];

/**
 * The public demo is a static export built without a real API address, so API_URL is the developer default.
 * A visitor's browser must not send anything to its own localhost: on such a page there is nobody to report to.
 */
function hasReachableApi(): boolean {
  const apiHost = new URL(API_URL, window.location.href).hostname;
  const local = (host: string) => host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  return !local(apiHost) || local(window.location.hostname);
}

export function reportError(error: unknown, where?: string): Promise<string | null> {
  if (typeof window === "undefined" || !hasReachableApi()) return Promise.resolve(null);
  const failure = error instanceof Error ? error : new Error(typeof error === "string" ? error : "Неизвестная ошибка");
  const message = `${failure.name}: ${failure.message}`.slice(0, 1900);
  if (IGNORED.some((pattern) => pattern.test(failure.message))) return Promise.resolve(null);
  const key = `${message}|${window.location.pathname}`;
  const known = sent.get(key);
  if (known) return known;
  if (sent.size >= MAX_PER_PAGE) return Promise.resolve(null);
  const pending = send(failure, message, where);
  sent.set(key, pending);
  return pending;
}

async function send(failure: Error, message: string, where?: string): Promise<string | null> {
  try {
    const response = await fetch(`${API_URL}/errors/client`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      keepalive: true,
      body: JSON.stringify({
        message: where ? `${message} [${where}]`.slice(0, 2000) : message,
        stack: (failure.stack ?? "").slice(0, 9000),
        // The path only: a query string can hold a search term or a phone number.
        url: window.location.pathname,
      }),
    });
    if (!response.ok) return null;
    return ((await response.json()) as { reference?: string | null }).reference ?? null;
  } catch {
    return null;
  }
}
