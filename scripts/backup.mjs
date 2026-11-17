// Backup of everything a Samad server cannot recreate: the database and the uploaded files (passport scans, facades).
//
//   node --env-file=.env scripts/backup.mjs
//
// Makes  <BACKUP_DIR>/samad-<date>_<time>/  with  db.dump  (pg_dump custom format),  files/  and  manifest.json,
// checks that the dump can be read back, copies the folder to BACKUP_MIRROR_DIR when set, then removes old backups.
// Exit code 0 only when all of that worked: the scheduler reports anything else as a failure.
//
// Settings (environment, all optional except DATABASE_URL):
//   BACKUP_DIR          where backups live; default ./backups (git-ignored). Put it on another disk when you can.
//   BACKUP_MIRROR_DIR   a second place for each backup: a mounted network or cloud folder. A copy that sits on the
//                       same disk as the database dies together with it.
//   BACKUP_KEEP_DAYS    every backup of the last N days is kept; default 14.
//   BACKUP_KEEP_MONTHS  the first backup of each of the last N months is kept as well; default 12.
//   FILES_DIR           uploaded files; default apps/api/storage (the same variable the API reads).
//   PG_BIN              folder with pg_dump and pg_restore when they are not on PATH.
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BACKUP_NAME, backupDir, databaseUrl, fail, filesDir, listBackups, megabytes, run } from "./backup-lib.mjs";

const keepDays = Number(process.env.BACKUP_KEEP_DAYS ?? 14);
const keepMonths = Number(process.env.BACKUP_KEEP_MONTHS ?? 12);
if (!Number.isInteger(keepDays) || keepDays < 1 || !Number.isInteger(keepMonths) || keepMonths < 0) {
  fail("BACKUP_KEEP_DAYS — целое от 1, BACKUP_KEEP_MONTHS — целое от 0");
}

const pad = (value) => String(value).padStart(2, "0");
const now = new Date();
const name = `samad-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
const root = backupDir();
const partial = join(root, `${name}.partial`);
const target = join(root, name);
mkdirSync(partial, { recursive: true });

function folderSize(dir) {
  let bytes = 0;
  let count = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      const inner = folderSize(path);
      bytes += inner.bytes;
      count += inner.count;
    } else {
      bytes += statSync(path).size;
      count += 1;
    }
  }
  return { bytes, count };
}

try {
  // 1. The database. Custom format: compressed, and pg_restore can restore one table out of it.
  const dump = join(partial, "db.dump");
  run("pg_dump", ["--format=custom", "--no-owner", "--no-privileges", `--file=${dump}`, `--dbname=${databaseUrl()}`]);

  // 2. The dump must be readable and must contain the data of the main tables, or it is not a backup.
  const listing = run("pg_restore", ["--list", dump]);
  const tables = [...listing.matchAll(/TABLE DATA public (\S+)/g)].map((match) => match[1]);
  for (const required of ["Tenant", "User", "CashTransaction", "_prisma_migrations"]) {
    if (!tables.includes(required)) fail(`в дампе нет данных таблицы ${required}: копия не годится`);
  }

  // 3. Uploaded files: the database only stores their names.
  const source = filesDir();
  let files = { bytes: 0, count: 0 };
  if (existsSync(source)) {
    cpSync(source, join(partial, "files"), { recursive: true });
    files = folderSize(join(partial, "files"));
  } else {
    mkdirSync(join(partial, "files"));
  }

  const manifest = {
    name,
    createdAt: now.toISOString(),
    dumpBytes: statSync(dump).size,
    tables: tables.length,
    files: files.count,
    filesBytes: files.bytes,
    filesFrom: source,
  };
  writeFileSync(join(partial, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  // The folder gets its real name only now: a run that died half-way never looks like a finished backup.
  renameSync(partial, target);
  console.log(`Копия готова: ${target}`);
  console.log(`  база ${megabytes(manifest.dumpBytes)}, таблиц с данными ${manifest.tables}; файлов ${manifest.files} (${megabytes(manifest.filesBytes)})`);

  // 4. The second place.
  const mirror = process.env.BACKUP_MIRROR_DIR;
  if (mirror) {
    const mirrorPartial = join(mirror, `${name}.partial`);
    mkdirSync(mirror, { recursive: true });
    cpSync(target, mirrorPartial, { recursive: true });
    renameSync(mirrorPartial, join(mirror, name));
    console.log(`  вторая копия: ${join(mirror, name)}`);
  } else {
    console.log("  ВНИМАНИЕ: BACKUP_MIRROR_DIR не задан — копия лежит только на этом сервере.");
  }

  // 5. Old backups go only after a new one exists, here and in the mirror.
  for (const dir of mirror ? [root, mirror] : [root]) {
    const removed = prune(dir);
    if (removed.length) console.log(`  удалено старых в ${dir}: ${removed.length}`);
  }
} catch (error) {
  rmSync(partial, { recursive: true, force: true });
  fail(error instanceof Error ? error.message : String(error));
}

/** Keeps every backup of the last keepDays days and the first backup of each of the last keepMonths months. */
function prune(dir) {
  const all = listBackups(dir);
  const dayOf = (item) => item.name.slice(6, 16);
  const cutoffDay = new Date(now.getTime() - (keepDays - 1) * 86400000);
  const cutoff = `${cutoffDay.getFullYear()}-${pad(cutoffDay.getMonth() + 1)}-${pad(cutoffDay.getDate())}`;
  const firstMonth = new Date(now.getFullYear(), now.getMonth() - (keepMonths - 1), 1);
  const monthCutoff = `${firstMonth.getFullYear()}-${pad(firstMonth.getMonth() + 1)}`;
  const monthly = new Set();
  const seenMonths = new Set();
  for (const item of all) {
    const month = dayOf(item).slice(0, 7);
    if (keepMonths > 0 && month >= monthCutoff && !seenMonths.has(month)) {
      seenMonths.add(month);
      monthly.add(item.name);
    }
  }
  const removed = [];
  for (const item of all) {
    if (dayOf(item) >= cutoff || monthly.has(item.name) || item.name === name) continue;
    rmSync(item.path, { recursive: true, force: true });
    removed.push(item.name);
  }
  // Leftovers of runs that died: older than a day, so a backup running right now is never touched.
  if (existsSync(dir)) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const base = entry.name.replace(/\.partial$/, "");
      if (!entry.isDirectory() || !entry.name.endsWith(".partial") || !BACKUP_NAME.test(base)) continue;
      const path = join(dir, entry.name);
      if (now.getTime() - statSync(path).mtimeMs > 86400000) rmSync(path, { recursive: true, force: true });
    }
  }
  return removed;
}
