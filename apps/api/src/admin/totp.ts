import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { jwtSecret } from "../auth/auth.module";

/**
 * Time-based one-time codes (RFC 6238: SHA-1, 6 digits, 30 seconds), the kind Google Authenticator, Microsoft
 * Authenticator and 1Password show. Written on node:crypto, so the second factor adds no dependency.
 */
const STEP_SECONDS = 30;
const DIGITS = 6;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Buffer): string {
  let bits = "";
  for (const byte of bytes) bits += byte.toString(2).padStart(8, "0");
  let out = "";
  for (let index = 0; index < bits.length; index += 5) out += ALPHABET[parseInt(bits.slice(index, index + 5).padEnd(5, "0"), 2)];
  return out;
}

export function base32Decode(text: string): Buffer {
  let bits = "";
  for (const char of text.toUpperCase().replace(/[^A-Z2-7]/g, "")) bits += ALPHABET.indexOf(char).toString(2).padStart(5, "0");
  const bytes: number[] = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) bytes.push(parseInt(bits.slice(index, index + 8), 2));
  return Buffer.from(bytes);
}

/** A new 160-bit secret in base32, as authenticator apps expect it. */
export function newTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

function codeAt(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const value = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(value % 10 ** DIGITS).padStart(DIGITS, "0");
}

export const currentStep = (now: number = Date.now()): number => Math.floor(now / 1000 / STEP_SECONDS);

/**
 * The step a code belongs to, or null when it is wrong. One step either side is accepted for clock drift;
 * a step at or before `afterStep` is refused, so a code seen over the shoulder cannot be used a second time.
 */
export function matchTotp(secret: string, code: string, afterStep: number, now: number = Date.now()): number | null {
  const given = Buffer.from(code.replace(/\s/g, ""));
  if (given.length !== DIGITS) return null;
  const step = currentStep(now);
  for (const candidate of [step, step - 1, step + 1]) {
    if (candidate <= afterStep) continue;
    if (timingSafeEqual(given, Buffer.from(codeAt(secret, candidate)))) return candidate;
  }
  return null;
}

/** What the QR code carries: the authenticator app reads the account name and the secret from it. */
export function otpauthUri(email: string, secret: string): string {
  const issuer = "Samad Admin";
  return `otpauth://totp/${encodeURIComponent(`${issuer}:${email}`)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

/** The secret is stored encrypted: a copy of the database alone does not give out the second factor. */
const key = () => createHash("sha256").update(`${jwtSecret()}:admin-totp`).digest();

export function sealSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((part) => part.toString("base64url")).join(".");
}

/** Null when the stored value cannot be opened (JWT_SECRET changed): the account then enrols again. */
export function openSecret(sealed: string | null | undefined): string | null {
  if (!sealed) return null;
  const [iv, tag, body] = sealed.split(".").map((part) => Buffer.from(part, "base64url"));
  if (!iv || !tag || !body) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
