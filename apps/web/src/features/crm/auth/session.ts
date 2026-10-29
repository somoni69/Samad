import { safeCrmTarget } from "@wedom/shared";

/** A pending e-mail code step survives a reload without ever storing a password or a code. */
const EMAIL_KEY = "samad.pending-email";
const MODE_KEY = "samad.pending-mode";

export type PendingMode = "login-code" | "register-code";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function read(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Storage may be blocked: the form still works for this tab.
  }
}

function remove(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Nothing to clean up when storage is unavailable.
  }
}

export function isEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

/** The e-mail behind a code step, but only when it belongs to the same flow. */
export function readPendingEmail(mode: PendingMode): string | null {
  if (read(MODE_KEY) !== mode) return null;
  const email = read(EMAIL_KEY)?.trim();
  return email ? email : null;
}

export function rememberPendingEmail(mode: PendingMode, email: string): void {
  write(MODE_KEY, mode);
  write(EMAIL_KEY, email.trim());
}

export function clearPendingEmail(): void {
  remove(MODE_KEY);
  remove(EMAIL_KEY);
}

/**
 * The one redirect rule lives in @wedom/shared, so the web forms and the API agree.
 * Re-exported here: the auth screens keep importing it from this module.
 */
export { safeCrmTarget };
