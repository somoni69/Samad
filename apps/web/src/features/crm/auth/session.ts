/** A pending e-mail code step survives a reload without ever storing a password or a code. */
const EMAIL_KEY = "samad.pending-email";
const MODE_KEY = "samad.pending-mode";

export type PendingMode = "login-code" | "register-code";

const CRM_ROOT = "/crm";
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
 * Only same-origin CRM routes are valid destinations. Auth screens cannot be a target:
 * that would bounce a signed-in visitor back to the form.
 */
export function safeCrmTarget(raw: string | null): string {
  if (!raw) return CRM_ROOT;
  if (raw.includes("\\") || /[\u0000-\u001f\u007f]/.test(raw)) return CRM_ROOT;
  if (!(raw === CRM_ROOT || raw.startsWith(`${CRM_ROOT}/`) || raw.startsWith(`${CRM_ROOT}?`) || raw.startsWith(`${CRM_ROOT}#`))) {
    return CRM_ROOT;
  }
  const path = raw.split(/[?#]/)[0];
  if (path === "/crm/login" || path.startsWith("/crm/login/")) return CRM_ROOT;
  if (path === "/crm/register" || path.startsWith("/crm/register/")) return CRM_ROOT;
  return raw;
}
