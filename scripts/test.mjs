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

/**
 * A real failure, possible only because the database is disposable: a table is dropped under the running API.
 * The request must get a plain sentence with a reference, never the database's own message, and the failure must be
 * stored once however many times it repeats.
 */
async function serverFailure(scratchUrl) {
  const email = `qa-sec-fail-${Date.now().toString(36)}@example.test`;
  const headers = { "content-type": "application/json", origin: "http://localhost:3100" };
  const post = (path, body, cookie) => fetch(`${API}${path}`, { method: "POST", headers: { ...headers, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  const phone = `+992 78${String(Date.now()).slice(-7)}`;
  const start = await (await post("/auth/register/start", { name: "QA Fail", company: "QA-SEC-FAIL", email, phone })).json();
  const verify = await post("/auth/register/verify", { email, code: start.devCode });
  const cookie = (verify.headers.getSetCookie?.() ?? []).map((line) => line.split(";")[0]).find((pair) => pair.includes("session="));
  sql(scratchUrl, 'DROP TABLE "LeadNote", "Lead" CASCADE');
  const answers = [];
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(`${API}/leads`, { headers: { cookie } });
    answers.push({ status: response.status, body: await response.json().catch(() => null) });
  }
  const text = JSON.stringify(answers);
  const leaked = /prisma|relation|does not exist|Lead"|at\s+\w+.*\.js/i.test(text);
  const rows = sql(scratchUrl, `SELECT source || '|' || count || '|' || path || '|' || coalesce("userEmail", '') || '|' || id FROM "ErrorReport" WHERE source = 'api'`).split(/\r?\n/).filter(Boolean);
  const [source, count, path, user, id] = (rows[0] ?? "").split("|");
  step("сбой сервера: клиент получает 500 с понятным текстом", answers.every((answer) => answer.status === 500 && typeof answer.body?.message === "string" && answer.body.message.startsWith("Ошибка на сервере")), "");
  step("сбой сервера: текст базы наружу не уходит", !leaked, leaked ? text.slice(0, 300) : "");
  const stored = rows.length === 1 && source === "api" && count === "3" && path === "GET /api/leads" && user === email;
  step("сбой сервера: записан один раз со счётчиком", stored, stored ? "" : rows.join(" ; ").slice(0, 300));
  step("сбой сервера: номер в ответе совпадает с записью", answers[0].body?.reference === id, answers[0].body?.reference === id ? "" : `${answers[0].body?.reference} / ${id}`);
  const other = await fetch(`${API}/projects`, { headers: { cookie } });
  step("после сбоя API продолжает отвечать", other.status === 200, other.status === 200 ? "" : String(other.status));
}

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
      // Sign-in codes go to the log and come back to the scripts as devCode; the same person may sign in twice in a row.
      SMS_MODE: "console",
      SMS_COOLDOWN_MS: "1",
      OVERDUE_SCAN: "off",
      JWT_SECRET: randomBytes(32).toString("hex"),
      ADMIN_EMAIL: "qa-admin@example.test",
      ADMIN_PASSWORD_HASH: `${salt.toString("hex")}:${scryptSync(adminPassword, salt, 64).toString("hex")}`,
    };

    /** Starts the API on the scratch database and waits for `db:true`. */
    const startApi = async (extra) => {
      apiLog = "";
      api = spawn(process.execPath, [join("apps", "api", "dist", "main.js")], { cwd: ROOT, env: { ...env, ...extra }, stdio: ["ignore", "pipe", "pipe"] });
      api.stdout.on("data", (chunk) => (apiLog += chunk));
      api.stderr.on("data", (chunk) => (apiLog += chunk));
      let lastHealth = "";
      for (let attempt = 0; attempt < 60 && api.exitCode === null; attempt += 1) {
        try {
          const health = await (await fetch(`${API}/health`)).json();
          lastHealth = JSON.stringify(health);
          if (health.db === true) return { ok: true, detail: "" };
        } catch (error) {
          // not listening yet
          lastHealth = String(error?.cause?.code ?? error);
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      return { ok: false, detail: `${lastHealth} ${apiLog.split("\n").filter((line) => /ERROR|WARN/.test(line)).slice(-4).join(" | ")}`.slice(0, 600) };
    };
    const stopApi = async () => {
      if (api && api.exitCode === null) {
        api.kill();
        await new Promise((resolve) => api.once("exit", resolve));
      }
    };

    // The older scripts make their throwaway companies through self-registration, so this first run keeps it open.
    const first = await startApi({ SELF_REGISTRATION: "open" });
    step("API поднялся на пустой базе", first.ok, first.detail);
    if (!first.ok) return;

    const scripts = join("apps", "api", "scripts");
    report("изоляция компаний", node([join(scripts, "security", "isolation-test.mjs"), API]), (r) => r.status === 0 && /findings: 0\b/.test(r.stdout));
    report("лицензия и админ-панель", node([join(scripts, "security", "licence-admin-test.mjs"), Date.now().toString(36), API], { QA_ADMIN_PASSWORD: adminPassword }));
    report("деньги: график, платежи, касса", node([join(scripts, "tests", "money-test.mjs"), API]));
    report("склад: приходы, заявки, ликвидация, гонки", node([join(scripts, "tests", "warehouse-test.mjs"), API]));
    report("ведомость: начисление, выплаты, ликвидация, гонки", node([join(scripts, "tests", "payroll-test.mjs"), API]));
    report("квартплата: начисление, оплаты, ликвидация, заявки", node([join(scripts, "tests", "housing-test.mjs"), API]));
    report("обмен валют: курсы, обе стороны, гонки, ликвидация", node([join(scripts, "tests", "exchange-test.mjs"), API]));
    report("печатные формы: содержание, PDF и DOCX", node([join(scripts, "tests", "documents-test.mjs"), API]));

    const errors = apiLog.split("\n").filter((line) => /\bERROR\b/.test(line));
    step("в журнале API нет ошибок сервера", errors.length === 0, errors.slice(0, 3).join(" | ").slice(0, 400));

    await serverFailure(scratchUrl);

    // The server as it runs for customers: registration closed, companies come through requests and the admin panel.
    // The owner enrolled an authenticator in the licence test; the contact test enrols its own, so that one is dropped.
    await stopApi();
    sql(scratchUrl, `UPDATE "PlatformAdmin" SET "totpSecret" = NULL, "totpEnabledAt" = NULL, "totpLastStep" = 0 WHERE email = 'qa-admin@example.test'`);
    const closed = await startApi({});
    step("API поднялся с закрытой регистрацией", closed.ok, closed.detail);
    if (!closed.ok) return;
    report("заявки и подключение компании", node([join(scripts, "tests", "contact-test.mjs"), Date.now().toString(36), API], { QA_ADMIN_PASSWORD: adminPassword }));
    const closedErrors = apiLog.split("\n").filter((line) => /\bERROR\b/.test(line));
    step("закрытая регистрация: в журнале API нет ошибок", closedErrors.length === 0, closedErrors.slice(0, 3).join(" | ").slice(0, 400));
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
