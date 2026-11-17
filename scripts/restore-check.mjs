// Proves that a backup restores: loads it into a throwaway database on the same Postgres server, counts the rows,
// compares the files with the manifest, then drops the throwaway database. The working database is only read.
//
//   node --env-file=.env scripts/restore-check.mjs            the newest backup
//   node --env-file=.env scripts/restore-check.mjs <folder>   a given one
//
// The database user needs the right to create databases (ALTER ROLE <user> CREATEDB).
// A backup that was never restored is a hope, not a backup: run this after setting up and then once a month.
//
// A real restore after an accident (the API stopped, an empty database created first):
//   pg_restore --no-owner --no-privileges --dbname=<url of the empty database> <folder>/db.dump
//   and copy <folder>/files/ back to FILES_DIR.
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { backupDir, databaseUrl, fail, listBackups, megabytes, run, sql, withDatabase } from "./backup-lib.mjs";

const given = process.argv[2];
const backups = listBackups();
const backup = given ? listBackups(resolve(given, "..")).find((item) => item.path === resolve(given)) : backups[backups.length - 1];
if (!backup) fail(given ? `${given} — не папка готовой копии (нет manifest.json)` : `в ${backupDir()} нет ни одной готовой копии`);

const url = databaseUrl();
const scratch = `samad_restore_check_${Date.now()}`;
const scratchUrl = withDatabase(url, scratch);

console.log(`Проверяю копию ${backup.name} (${megabytes(backup.manifest.dumpBytes)})`);
try {
  sql(url, `CREATE DATABASE "${scratch}"`);
} catch (error) {
  fail(`${error.message}. Пользователю базы нужно право создавать базы: ALTER ROLE <пользователь> CREATEDB`);
}
let ok = true;
try {
  run("pg_restore", ["--no-owner", "--no-privileges", "--exit-on-error", `--dbname=${scratchUrl}`, join(backup.path, "db.dump")]);

  // Row counts of every table in the restored copy, by an exact count, not by statistics.
  const tables = sql(scratchUrl, "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1")
    // psql on Windows ends lines with \r\n: a stray \r would become part of the table name.
    .split(/\r?\n/)
    .filter(Boolean);
  const counts = {};
  for (const table of tables) counts[table] = Number(sql(scratchUrl, `SELECT count(*) FROM "${table}"`));
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  console.log(`  восстановлено таблиц: ${tables.length}, строк всего: ${total}`);
  for (const table of ["Tenant", "User", "Client", "Contract", "ClientPayment", "CashTransaction", "AuditLog"]) {
    console.log(`    ${table}: ${counts[table] ?? "нет таблицы"}`);
  }
  if (!counts.Tenant) {
    ok = false;
    console.error("  ОШИБКА: в восстановленной базе нет ни одной компании");
  }
  if (tables.length !== backup.manifest.tables) {
    // Empty tables still have a TABLE DATA entry, so the two numbers must agree.
    ok = false;
    console.error(`  ОШИБКА: в манифесте таблиц ${backup.manifest.tables}, восстановилось ${tables.length}`);
  }
  const migrations = Number(sql(scratchUrl, 'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL'));
  console.log(`    применённых миграций: ${migrations}`);
  const indexes = Number(sql(scratchUrl, "SELECT count(*) FROM pg_indexes WHERE schemaname = 'public'"));
  console.log(`    индексов: ${indexes}`);

  // Files: same number and size as when the backup was made.
  const walk = (dir) => {
    let bytes = 0;
    let count = 0;
    if (!existsSync(dir)) return { bytes, count };
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        const inner = walk(path);
        bytes += inner.bytes;
        count += inner.count;
      } else {
        bytes += statSync(path).size;
        count += 1;
      }
    }
    return { bytes, count };
  };
  const files = walk(join(backup.path, "files"));
  console.log(`  файлов в копии: ${files.count} (${megabytes(files.bytes)})`);
  if (files.count !== backup.manifest.files || files.bytes !== backup.manifest.filesBytes) {
    ok = false;
    console.error(`  ОШИБКА: в манифесте файлов ${backup.manifest.files} (${backup.manifest.filesBytes} байт), в папке ${files.count} (${files.bytes} байт)`);
  }
} catch (error) {
  ok = false;
  console.error(`  ОШИБКА: ${error.message}`);
} finally {
  // Dropped even when the restore failed: a forgotten copy of customers' data must not stay on the server.
  if (sql(url, `DROP DATABASE IF EXISTS "${scratch}"`, { quiet: true }) === null) {
    console.error(`  ВНИМАНИЕ: временная база ${scratch} не удалилась, удалите её вручную`);
  }
}
if (!ok) process.exit(1);
console.log("Копия восстанавливается. Временная база удалена.");
