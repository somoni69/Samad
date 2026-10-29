/**
 * The one rule for post-sign-in destinations. The web forms and the Google callback must agree,
 * so the rule lives here instead of being written twice.
 *
 * Only same-origin CRM routes are valid targets. The auth screens can never be a target:
 * that would bounce a signed-in visitor back to the form.
 */
const CRM_ROOT = "/crm";

/** Screens that must never be a redirect target — a visitor who lands there is stuck in a loop. */
const AUTH_SCREENS = ["/crm/login", "/crm/register", "/crm/invite"];

export function safeCrmTarget(raw: string | null | undefined): string {
  if (!raw) return CRM_ROOT;
  const value = raw.trim();
  if (!value || value.length > 512) return CRM_ROOT;
  // A backslash or a control character is the shape of a protocol-relative or header-injection attempt.
  if (value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) return CRM_ROOT;
  if (!(value === CRM_ROOT || value.startsWith(`${CRM_ROOT}/`) || value.startsWith(`${CRM_ROOT}?`) || value.startsWith(`${CRM_ROOT}#`))) {
    return CRM_ROOT;
  }
  const path = value.split(/[?#]/)[0];
  if (AUTH_SCREENS.some((screen) => path === screen || path.startsWith(`${screen}/`))) return CRM_ROOT;
  return value;
}
