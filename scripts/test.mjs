// `pnpm test`: everything that can be checked without a person.
//
//   1. Unit tests (node:test): money arithmetic, the installment schedule, the licence calendar, one-time codes.
//   2. The API end to end on a scratch database: company isolation, the licence and the admin panel, money.
//
// The scratch database `samad_test_<time>` is created next to the one in DATABASE_URL, gets every migration, and is
// dropped at the end, so the working database is never read or written. The API under test runs on port 4180 with
// console mail (no letter can leave) and a throwaway admin account.
//
//   node --env-file=.env scripts/test.mjs          everything (the builds must be fresh: `pnpm test` does them)
//   node scripts/test.mjs --unit                   unit tests only, no database needed
import { spawn, spawnSync } from "node:child_process";
import { randomBytes, scryptSync } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT, databaseUrl, sql, withDatabase } from "./backup-lib.mjs";

const unitOnly = process.argv.includes("--unit");
const PORT = process.env.TEST_API_PORT ?? "4180";
const API = `http://127.0.0.1:${PORT}/api`;
const summary = [];
let failed = false;

function step(name, ok, detail = "") {
  summary.push(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed = true;
}

function node(args, env = {}) {
  return spawnSync(process.execPath, args, { cwd: ROOT, encoding: "utf8", env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024 });
}

/** Prints what a failed script said; a passing one stays quiet except for its last line. */
function report(name, result, okWhen = (r) => r.status === 0) {
  const out = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
  const ok = okWhen(result);
  if (!ok) console.log(`\n----- ${name} -----\n${out.split("\n").filter((line) => !line.startsWith("ok  ")).slice(-60).join("\n")}\n`);
  step(name, ok, out.split("\n").filter((line) => /\d+ ok, \d+ failed|findings: \d+|^ℹ (tests|pass|fail) /.test(line)).map((line) => line.replace(/^ℹ /, "").replace(/\. Tenant.*/, "")).join(", "));
  return out;
}

// ---- 1. Unit tests
const unitFiles = [join("packages", "shared", "test"), join("apps", "api", "test")].flatMap((dir) =>
  existsSync(join(ROOT, dir)) ? readdirSync(join(ROOT, dir)).filter((file) => file.endsWith(".test.mjs")).map((file) => join(dir, file)) : [],
);
report("модульные тесты", node(["--test", ...unitFiles], { JWT_SECRET: "unit-test-secret-0123456789-abcdefghijklmnop" }));

// ---- 2. The API on a scratch database
if (!unitOnly) await integration();

console.log(`\n${summary.join("\n")}\n\n${failed ? "ЕСТЬ ОШИБКИ" : "Все проверки прошли"}`);
process.exit(failed ? 1 : 0);

async function integration() {
  if (process.env.NODE_ENV === "production") {
    step("проверки API", false, "NODE_ENV=production: на боевом сервере тесты не запускаются");
    return;
  }
  const url = databaseUrl();
  const scratch = `samad_test_${Date.now()}`;
  const scratchUrl = withDatabase(url, scratch);
  const adminPassword = randomBytes(18).toString("base64url");
  const salt = randomBytes(16);
  let api;
  let apiLog = "";
  try {
    sql(url, `CREATE DATABASE "${scratch}"`);
    const migrate = node([join("packages", "db", "node_modules", "prisma", "build", "index.js"), "migrate", "deploy", "--schema", join("packages", "db", "prisma", "schema.prisma")], { DATABASE_URL: scratchUrl });
    report("миграции на пустой базе", migrate);
    if (migrate.status !== 0) return;

    // Only what the API needs: nothing of the developer's .env (SMTP, the real admin) reaches the process under test.
    const env = {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      NODE_ENV: "test",
      DATABASE_URL: scratchUrl,
      API_PORT: PORT,
      WEB_ORIGIN: "http://localhost:3100",
      MAIL_MODE: "console",
      OVERDUE_SCAN: "off",
      JWT_SECRET: randomBytes(32).toString("hex"),
      ADMIN_EMAIL: "qa-admin@example.test",
      ADMIN_PASSWORD_HASH: `${salt.toString("hex")}:${scryptSync(adminPassword, salt, 64).toString("hex")}`,
    };
    api = spawn(process.execPath, [join("apps", "api", "dist", "main.js")], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
    api.stdout.on("data", (chunk) => (apiLog += chunk));
    api.stderr.on("data", (chunk) => (apiLog += chunk));

    let healthy = false;
    let lastHealth = "";
    for (let attempt = 0; attempt < 60 && api.exitCode === null; attempt += 1) {
      try {
        const health = await (await fetch(`${API}/health`)).json();
        lastHealth = JSON.stringify(health);
        if (health.db === true) {
          healthy = true;
          break;
        }
      } catch (error) {
        // not listening yet
        lastHealth = String(error?.cause?.code ?? error);
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    step("API поднялся на пустой базе", healthy, healthy ? "" : `${lastHealth} ${apiLog.split("\n").filter((line) => /ERROR|WARN/.test(line)).slice(-4).join(" | ")}`.slice(0, 600));
    if (!healthy) return;

    const scripts = join("apps", "api", "scripts");
    report("изоляция компаний", node([join(scripts, "security", "isolation-test.mjs"), API]), (r) => r.status === 0 && /findings: 0\b/.test(r.stdout));
    report("лицензия и админ-панель", node([join(scripts, "security", "licence-admin-test.mjs"), Date.now().toString(36), API], { QA_ADMIN_PASSWORD: adminPassword }));
    report("деньги: график, платежи, касса", node([join(scripts, "tests", "money-test.mjs"), API]));

    const errors = apiLog.split("\n").filter((line) => /\bERROR\b/.test(line));
    step("в журнале API нет ошибок сервера", errors.length === 0, errors.slice(0, 3).join(" | ").slice(0, 400));
  } catch (error) {
    step("проверки API", false, error instanceof Error ? error.message : String(error));
  } finally {
    if (api && api.exitCode === null) {
      api.kill();
      await new Promise((resolve) => api.once("exit", resolve));
    }
    if (sql(url, `DROP DATABASE IF EXISTS "${scratch}" WITH (FORCE)`, { quiet: true }) === null) {
      step("временная база удалена", false, `удалите вручную: ${scratch}`);
    }
  }
}
