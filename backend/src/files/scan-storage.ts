import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

/** Document scans (passports, attachments) live as plain files next to facades: FILES_DIR/scans. Never public: read needs a token. */
export function scanDir(): string {
  const dir = resolve(process.env.FILES_DIR ?? join(__dirname, "..", "..", "storage"), "scans");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "application/pdf": "pdf" };
export const SCAN_MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", pdf: "application/pdf" };
export const SCAN_NAME = /^[a-f0-9]{32}\.(png|jpg|webp|pdf)$/;
/**
 * A task attachment keeps the same unguessable name with a `t` in front. The prefix is what tells the two
 * families apart on read: a passport scan follows the rights of the clients module, a photo pinned to a task
 * follows the rights of the tasks one — otherwise a storekeeper could not attach a file to their own card.
 */
export const TASK_SCAN_NAME = /^t[a-f0-9]{32}\.(png|jpg|webp|pdf)$/;

export async function saveScan(dataUrl: string, task = false): Promise<string | null> {
  const match = /^data:(image\/(?:png|jpeg|webp)|application\/pdf);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!match) return null;
  const buffer = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
  if (buffer.length === 0 || buffer.length > 1_500_000) return null;
  const name = `${task ? "t" : ""}${randomBytes(16).toString("hex")}.${EXT[match[1]]}`;
  await writeFile(join(scanDir(), name), buffer);
  return name;
}
