import { safeCrmTarget } from "@wedom/shared";

/** A pending SMS code step survives a reload without ever storing the code itself. */
const PHONE_KEY = "samad.pending-phone";

function read(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/** The phone behind a code step, if this tab is in the middle of one. */
export function readPendingPhone(): string | null {
  const phone = read(PHONE_KEY)?.trim();
  return phone ? phone : null;
}

export function rememberPendingPhone(phone: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(PHONE_KEY, phone.trim());
  } catch {
    // Storage may be blocked: the form still works for this tab.
  }
}

export function clearPendingPhone(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PHONE_KEY);
  } catch {
    // Nothing to clean up when storage is unavailable.
  }
}

/**
 * The one redirect rule lives in @wedom/shared, so the web forms and the API agree.
 * Re-exported here: the auth screens keep importing it from this module.
 */
export { safeCrmTarget };
