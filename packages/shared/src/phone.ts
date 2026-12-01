import { phoneDigits } from "./money";

/**
 * A Tajik mobile number as one key: «992» and nine digits. A staff phone is the sign-in identity, so
 * «+992 90 123-45-67», «90 123 45 67» and «992901234567» must all be the same person. Null when the input
 * is not a Tajik number of the right length.
 */
export function phoneKey(raw: string): string | null {
  const digits = phoneDigits(raw);
  if (digits.length === 9) return `992${digits}`;
  if (digits.length === 12 && digits.startsWith("992")) return digits;
  return null;
}

/** «+992 90 123 45 67»: how a sign-in number is shown back to the person. */
export function formatPhoneKey(key: string): string {
  const d = key.slice(3);
  return `+992 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 7)} ${d.slice(7, 9)}`;
}
