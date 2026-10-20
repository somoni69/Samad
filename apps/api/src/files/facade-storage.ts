import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { readdir, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

/** Facade images live as plain files (no MinIO): FILES_DIR/facades, default apps/api/storage/facades. */
export function facadeDir(): string {
  const dir = resolve(process.env.FILES_DIR ?? join(__dirname, "..", "..", "storage"), "facades");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
export const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };
export const FACADE_NAME = /^[a-f0-9]{32}\.(png|jpg|webp)$/;
const URL_PREFIX = "/files/facades/";

export function isFacadeUrl(value: string | null | undefined): value is string {
  return Boolean(value && value.startsWith(URL_PREFIX));
}

/** Stores a data URL (png/jpeg/webp) under a random, unguessable name and returns the API-relative URL, or null if unsupported. */
export async function saveDataUrl(dataUrl: string): Promise<string | null> {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!match) return null;
  const buffer = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
  if (buffer.length === 0) return null;
  const name = `${randomBytes(16).toString("hex")}.${EXT[match[1]]}`;
  await writeFile(join(facadeDir(), name), buffer);
  return `${URL_PREFIX}${name}`;
}

export async function removeFacade(url: string | null | undefined): Promise<void> {
  if (!isFacadeUrl(url)) return;
  const name = url.slice(URL_PREFIX.length).split("?")[0];
  if (!FACADE_NAME.test(name)) return;
  await unlink(join(facadeDir(), name)).catch(() => undefined);
}

export async function listFacadeFiles(): Promise<string[]> {
  return readdir(facadeDir());
}
