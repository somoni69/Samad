// Shared by backup.mjs and restore-check.mjs. Only node built-ins: the scripts must run on a bare server.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** A finished backup is a folder `samad-2026-11-17_030000` with db.dump, files/ and manifest.json. */
export const BACKUP_NAME = /^samad-(\d{4})-(\d{2})-(\d{2})_(\d{6})$/;

export function fail(message) {
  console.error(`ОШИБКА: ${message}`);
  process.exit(1);
}

/** Postgres tools do not accept Prisma's `?schema=public`; the rest of the URL is passed as is. */
export function databaseUrl() {
  const raw = process.env.DATABASE_URL;
  if (!raw) fail("DATABASE_URL не задан. Запускайте так: node --env-file=.env scripts/backup.mjs");
  return raw.replace(/\?.*$/, "");
}

/** Same server and credentials, another database name. */
export function withDatabase(url, name) {
  const parsed = new URL(url);
  parsed.pathname = `/${name}`;
  return parsed.toString();
}

/**
 * pg_dump and friends: PG_BIN when set, otherwise PATH, otherwise the Postgres bundled with this checkout on the
 * developer's Windows machine.
 */
export function pgTool(name) {
  const exe = process.platform === "win32" ? `${name}.exe` : name;
  if (process.env.PG_BIN) return join(process.env.PG_BIN, exe);
  const bundled = join(ROOT, ".pgdata-tools", "pgsql", "bin", exe);
  return existsSync(bundled) ? bundled : exe;
}

/**
 * Runs a Postgres tool and returns its output. A failure is thrown, not exited on, so the caller's `finally`
 * still runs (the restore check must drop its throwaway database whatever happens).
 */
export function run(tool, args, { quiet = false, input } = {}) {
  const result = spawnSync(pgTool(tool), args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, input });
  if (result.error) throw new Error(`${tool} не запускается (${result.error.message}). Укажите каталог с утилитами Postgres в PG_BIN.`);
  if (result.status !== 0) {
    if (quiet) return null;
    throw new Error(`${tool} завершился с кодом ${result.status}: ${(result.stderr || "").trim().split("\n").slice(-3).join(" | ")}`);
  }
  return result.stdout;
}

/** One SQL statement through psql's standard input: quoted table names survive every shell and Windows. */
export function sql(url, query, options) {
  const out = run("psql", ["--no-psqlrc", "--tuples-only", "--no-align", "--quiet", "--set=ON_ERROR_STOP=1", `--dbname=${url}`], { ...options, input: `${query};\n` });
  return out === null ? null : out.trim();
}

export function backupDir() {
  return resolve(ROOT, process.env.BACKUP_DIR ?? "backups");
}

export function filesDir() {
  return resolve(ROOT, process.env.FILES_DIR ?? join("apps", "api", "storage"));
}

/** Finished backups, oldest first. A folder without a manifest is an interrupted run and does not count. */
export function listBackups(dir = backupDir()) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && BACKUP_NAME.test(entry.name) && existsSync(join(dir, entry.name, "manifest.json")))
    .map((entry) => ({ name: entry.name, path: join(dir, entry.name), manifest: JSON.parse(readFileSync(join(dir, entry.name, "manifest.json"), "utf8")) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const megabytes = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
