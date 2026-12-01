// Licence enforcement through the admin panel API, on two throwaway companies (names QA-SEC-*).
// Start the API with MAIL_MODE=console and SMS_MODE=console, not in production, and a throwaway admin account in its environment:
//   ADMIN_EMAIL=qa-admin@example.test ADMIN_PASSWORD_HASH=<hash of QA_ADMIN_PASSWORD from scripts/admin-password.mjs>
// Usage: QA_ADMIN_PASSWORD=<password> node licence-admin-test.mjs <stamp> [api]
// Remove the companies and the test administrators afterwards with cleanup.sql.
import { createHmac } from "node:crypto";

const stamp = process.argv[2];
const API = process.argv[3] ?? "http://localhost:4100/api";
const ORIGIN = "http://localhost:3100";
if (!stamp) throw new Error("usage: node licence-admin-test.mjs <stamp> [api]");

// Staff sign in by phone and an SMS code: every account in a run needs its own Tajik number.
let phoneSeq = 0;
const phoneBase = String(Date.now()).slice(-5);
const qaPhone = () => `+992 77${phoneBase}${String((phoneSeq += 1) % 100).padStart(2, "0")}`;
/** Signs a cookie client in with the code the test API echoes back (SMS_MODE=console, not production). */
async function smsLogin(call, phone) {
  const sent = await call("POST", "/auth/sms/request", { phone });
  if (!sent.json?.devCode) return sent;
  return call("POST", "/auth/sms/verify", { phone, code: sent.json.devCode });
}

function client() {
  let cookie = "";
  return async (method, path, body) => {
    const res = await fetch(API + path, {
      method,
      headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const line of res.headers.getSetCookie?.() ?? []) {
      const pair = line.split(";")[0];
      // Staff session or admin cookie; an emptied cookie (logout) clears it.
      if (pair.includes("session=") || pair.includes("samad_admin=")) cookie = pair.endsWith("=") ? "" : pair;
    }
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = text.slice(0, 80);
    }
    return { status: res.status, json };
  };
}

async function register(label, email) {
  const call = client();
  const phone = qaPhone();
  const start = await call("POST", "/auth/register/start", { name: `QA ${label}`, company: `QA-SEC-${label}-${stamp}`, email, phone });
  if (!start.json.devCode) throw new Error(`register ${label}: ${start.status} ${JSON.stringify(start.json)}`);
  const verify = await call("POST", "/auth/register/verify", { email, code: start.json.devCode });
  if (verify.status !== 200) throw new Error(`verify ${label}: ${verify.status}`);
  return { call, tenantId: verify.json.tenant.id, email, phone };
}

// The code an authenticator app would show for a base32 secret (RFC 6238), `shift` steps of 30 seconds from now.
function totp(secret, shift = 0) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret) bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + shift));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1e6).padStart(6, "0");
}

const results = [];
let failed = 0;
function expect(label, actual, wanted) {
  const ok = Array.isArray(wanted) ? wanted.includes(actual) : actual === wanted;
  if (!ok) failed += 1;
  results.push(`${ok ? "ok  " : "FAIL"} ${label}: ${JSON.stringify(actual)}${ok ? "" : ` (ждали ${JSON.stringify(wanted)})`}`);
}

const shop = await register("SHOP", `qa-sec-shop-${stamp}@example.test`);
const admin = { call: client() };
expect("admin wrong password", (await admin.call("POST", "/admin/auth/login", { email: "qa-admin@example.test", password: "wrong-password-123" })).status, 401);
// 0. Sign-in is two steps: the password alone opens nothing, the first sign-in enrols an authenticator.
// The owner row of a previous run must be removed first (cleanup.sql does it), or this run cannot enrol.
const ownerLogin = { email: "qa-admin@example.test", password: process.env.QA_ADMIN_PASSWORD };
const first = await admin.call("POST", "/admin/auth/login", ownerLogin);
expect("password alone: asks to enrol", first.json.step, "setup");
expect("password alone: no session", (await admin.call("GET", "/admin/tenants")).status, 401);
const ownerSecret = first.json.secret;
expect("enrol: same secret on a repeat", (await admin.call("POST", "/admin/auth/login", ownerLogin)).json.secret, ownerSecret);
expect("enrol: wrong code", (await admin.call("POST", "/admin/auth/login", { ...ownerLogin, code: "000000" })).status, 401);
expect("enrol: malformed code", (await admin.call("POST", "/admin/auth/login", { ...ownerLogin, code: "12ab" })).status, 400);
expect("enrol: right code signs in", (await admin.call("POST", "/admin/auth/login", { ...ownerLogin, code: totp(ownerSecret, -1) })).json.step, "done");
expect("admin login", (await admin.call("GET", "/admin/auth/me")).json.owner, true);
const second2fa = client();
expect("enrolled: password alone asks for the code", (await second2fa("POST", "/admin/auth/login", ownerLogin)).json.step, "code");
expect("enrolled: the secret is not shown again", JSON.stringify((await second2fa("POST", "/admin/auth/login", ownerLogin)).json).includes(ownerSecret), false);
expect("enrolled: a used code is refused", (await second2fa("POST", "/admin/auth/login", { ...ownerLogin, code: totp(ownerSecret, -1) })).status, 401);
expect("enrolled: a fresh code signs in", (await second2fa("POST", "/admin/auth/login", { ...ownerLogin, code: totp(ownerSecret, 0) })).json.step, "done");
expect("admin cookie does not open customer routes", (await admin.call("GET", "/leads")).status, 401);

// 1. A new company starts on the trial licence; it cannot reach the admin panel.
const me0 = (await shop.call("GET", "/auth/me")).json;
expect("trial: packages", me0.licence.packages.join(","), "sales,warehouse,construction,finance");
expect("trial: seat limit", me0.licence.seatLimit, 3);
expect("trial: seats used", me0.licence.seatsUsed, 1);
expect("customer GET /admin/tenants", (await shop.call("GET", "/admin/tenants")).status, 401);
expect("customer PATCH own licence", (await shop.call("PATCH", `/admin/tenants/${shop.tenantId}`, { seatLimit: 999 })).status, 401);
expect("forged admin cookie", (await fetch(API + "/admin/tenants", { headers: { cookie: "samad_admin=eyJ0eXAiOiJhZG1pbiJ9.AAAA" } })).status, 401);
expect("customer writes licence via records API", (await shop.call("PUT", "/records/licence/current", { data: { packages: ["sales"], seatLimit: 999 } })).status, 400);
expect("customer sets own tariff (field ignored)", (await shop.call("PATCH", "/tenants/me", { tariffPerUnit: 1 })).json?.tenant?.tariffPerUnit, 0);
expect("anonymous GET /admin/tenants", (await client()("GET", "/admin/tenants")).status, 401);

// 2. The admin sees the company and sells it Sales only, 2 seats.
const list = await admin.call("GET", "/admin/tenants");
expect("admin GET /admin/tenants", list.status, 200);
expect("admin sees the new company", list.json.some((row) => row.id === shop.tenantId), true);
const sold = await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { packages: ["sales"], seatLimit: 2, tariffPerUnit: 70, minAnnualFee: 9900 });
expect("admin saves licence", sold.status, 200);
expect("saved packages", sold.json.packages?.join(","), "sales");
expect("bad package refused", (await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { packages: ["casino"] })).status, 400);
expect("zero seats refused", (await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { seatLimit: 0 })).status, 400);

// 3. Packages are enforced on the server, not only hidden.
const me1 = (await shop.call("GET", "/auth/me")).json;
expect("me: cashbox hidden", me1.modules.cashbox, false);
expect("me: cashbox rights empty", (me1.permissions.cashbox ?? []).length, 0);
expect("me: leads kept", me1.modules.leads !== false, true);
expect("GET /leads (bought)", (await shop.call("GET", "/leads")).status, 200);
expect("GET /cash (finance not bought)", (await shop.call("GET", "/cash")).status, 403);
expect("GET /payroll (finance not bought)", (await shop.call("GET", "/payroll")).status, 403);
expect("GET /warehouse (not bought)", (await shop.call("GET", "/warehouse")).status, 403);
expect("GET /construction (not bought)", (await shop.call("GET", "/construction")).status, 403);
expect("GET /projects (base)", (await shop.call("GET", "/projects")).status, 200);
expect("GET /audit-log (system, rights of reports)", (await shop.call("GET", "/audit-log")).status, 200);
expect("customer switches unbought module on", (await shop.call("POST", "/settings/modules/cashbox", { enabled: true })).status, 403);
const searchGroups = JSON.stringify((await shop.call("GET", "/search?q=Касса")).json);
expect("search shows no cash orders", searchGroups.includes("cash_order") || searchGroups.includes("\"cash\""), false);

// 4. Seats: director + 1 = 2, the third account is refused; disabling frees a seat, re-enabling takes it back.
const staffPhone = {};
const add = (n) => {
  staffPhone[n] = qaPhone();
  return shop.call("POST", "/users", { fullName: `Сотрудник ${n}`, email: `qa-sec-shop-u${n}-${stamp}@example.test`, phone: staffPhone[n], role: "sales_manager", position: "Менеджер" });
};
const second = await add(1);
expect("2nd account (within 2)", second.status, 201);
const third = await add(2);
expect("3rd account (over 2)", third.status, 403);
expect("3rd account message", typeof third.json.message === "string" && third.json.message.includes("2 из 2"), true);
const secondId = second.json.user.id;
expect("disable 2nd account", (await shop.call("PATCH", `/users/${secondId}`, { active: false })).status, 200);
const fourth = await add(3);
expect("new account into freed seat", fourth.status, 201);
expect("re-enable 2nd over the limit", (await shop.call("PATCH", `/users/${secondId}`, { active: true })).status, 403);
// Lowering the limit below the current count disables nobody.
await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { seatLimit: 1 });
const meLow = (await shop.call("GET", "/auth/me")).json;
expect("limit 1 with 2 active: nobody disabled", meLow.licence.seatsUsed, 2);
await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { seatLimit: null });
expect("no limit: account accepted", (await add(4)).status, 201);

// 5. Blocking stops live sessions at once and sign-in; unblocking restores them.
const worker = client();
expect("employee signs in", (await smsLogin(worker, staffPhone[3])).status, 200);
expect("admin blocks", (await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { status: "blocked" })).json.status, "blocked");
expect("live director session after block", (await shop.call("GET", "/leads")).status, 401);
expect("live employee session after block", (await worker("GET", "/auth/me")).status, 401);
const relogin = await smsLogin(client(), shop.phone);
expect("sign-in of blocked company", relogin.status, 401);
expect("sign-in message", relogin.json.message, "Доступ компании к Samad приостановлен. Свяжитесь с Samad.");
expect("admin unblocks", (await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { status: "active" })).json.status, "active");
expect("director session back", (await shop.call("GET", "/leads")).status, 200);

// 5a. The paid period: the trial has an end date, a past date closes the company like a block, a new date reopens it.
const day = (shift) => new Date(Date.now() + 5 * 3600 * 1000 + shift * 86400 * 1000).toISOString().slice(0, 10);
expect("trial: paid until today + 14 days", me0.licence.paidUntil, day(14));
expect("customer writes own paid date", (await shop.call("PATCH", `/admin/tenants/${shop.tenantId}`, { paidUntil: "2099-01-01" })).status, 401);
expect("paid date of a wrong shape", (await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { paidUntil: "01.01.2030" })).status, 400);
expect("paid date not in the calendar", (await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { paidUntil: "2030-02-31" })).status, 400);
expect("paid until today: saved", (await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { paidUntil: day(0) })).json.paidUntil, day(0));
expect("last paid day: still open", (await shop.call("GET", "/leads")).status, 200);
expect("paid until yesterday: saved", (await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { paidUntil: day(-1) })).json.paidUntil, day(-1));
expect("expired: status stays active", (await admin.call("GET", "/admin/tenants")).json.find((row) => row.id === shop.tenantId).status, "active");
expect("expired: live director session", (await shop.call("GET", "/leads")).status, 401);
expect("expired: live employee session", (await worker("GET", "/auth/me")).status, 401);
const expiredLogin = await smsLogin(client(), shop.phone);
expect("expired: sign-in", expiredLogin.status, 401);
expect("expired: sign-in message", expiredLogin.json.message, "Срок лицензии Samad истёк. Чтобы продлить доступ, свяжитесь с Samad.");
expect("extended by a year: saved", (await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { paidUntil: day(365) })).json.paidUntil, day(365));
expect("extended: director session back", (await shop.call("GET", "/leads")).status, 200);
expect("extended: /auth/me shows the date", (await shop.call("GET", "/auth/me")).json.licence.paidUntil, day(365));
expect("other fields keep the date", (await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { seatLimit: 5 })).json.paidUntil, day(365));
expect("no end date: saved", (await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { paidUntil: null })).json.paidUntil, null);
expect("no end date: open", (await shop.call("GET", "/leads")).status, 200);

// 6. The customer's journal shows what Samad changed.
const journal = JSON.stringify((await shop.call("GET", "/audit-log")).json);
expect("journal has licence changes", journal.includes("update_licence"), true);

// 6a. Failures: a screen reports its crash, the same crash is counted, only the admin reads the list.
const crash = { message: `TypeError: QA ${stamp} cannot read properties of undefined`, stack: "TypeError: x\n    at CashboxScreen (chunk-abc.js:1:1)", url: "https://example.test/crm/cashbox?q=secret#frag" };
const reported = await shop.call("POST", "/errors/client", crash);
expect("screen reports a crash", reported.status, 202);
expect("crash gets a reference", typeof reported.json.reference === "string" && reported.json.reference.startsWith("err-"), true);
expect("same crash again: same reference", (await shop.call("POST", "/errors/client", crash)).json.reference, reported.json.reference);
expect("anonymous screen can report too", (await client()("POST", "/errors/client", { message: `Error: QA ${stamp} anonymous` })).status, 202);
expect("report without a message", (await shop.call("POST", "/errors/client", { stack: "x" })).status, 400);
expect("oversized report", (await shop.call("POST", "/errors/client", { message: "x".repeat(2001) })).status, 400);
expect("customer cannot read failures", (await shop.call("GET", "/admin/errors")).status, 401);
const seen = (await admin.call("GET", "/admin/errors")).json;
const mine = seen.rows.find((row) => row.id === reported.json.reference);
expect("admin sees the crash once, counted twice", `${mine?.source} x${mine?.count}`, "web x2");
expect("crash carries company and user from the session", `${mine?.tenant} ${mine?.userEmail}`, `QA-SEC-SHOP-${stamp} ${shop.email}`);
expect("crash path has no query string", mine?.path, "/crm/cashbox");
expect("anonymous crash has no user", seen.rows.find((row) => row.message.includes(`QA ${stamp} anonymous`))?.userEmail, null);
expect("customer cannot close failures", (await shop.call("POST", `/admin/errors/${reported.json.reference}/resolve`, {})).status, 401);
expect("admin closes the crash", (await admin.call("POST", `/admin/errors/${reported.json.reference}/resolve`, {})).json.resolved, 1);
expect("closed crash leaves the list", (await admin.call("GET", "/admin/errors")).json.rows.some((row) => row.id === reported.json.reference), false);
expect("closing it twice", (await admin.call("POST", `/admin/errors/${reported.json.reference}/resolve`, {})).status, 404);
expect("the crash happening again reopens the row", (await shop.call("POST", "/errors/client", crash)).json.reference, reported.json.reference);
expect("reopened with the counter kept", (await admin.call("GET", "/admin/errors")).json.rows.find((row) => row.id === reported.json.reference)?.count, 3);
expect("admin closes all", (await admin.call("POST", "/admin/errors/resolve-all", {})).json.resolved >= 2, true);
expect("no open failures left", (await admin.call("GET", "/admin/errors")).json.open, 0);

// 6b. Registration does not say whether an address is taken; campaign links cannot be walked or hijacked.
const fresh = await client()("POST", "/auth/register/start", { name: "QA", company: "QA-SEC-NEW", email: `qa-sec-new-${stamp}@example.test`, phone: qaPhone() });
const taken = await client()("POST", "/auth/register/start", { name: "QA", company: "QA-SEC-DUP", email: shop.email, phone: qaPhone() });
expect("register: free address", fresh.status, 200);
expect("register: taken address answers the same status", taken.status, 200);
expect("register: taken address answers the same body (apart from the local code echo)", JSON.stringify({ ...taken.json, email: "x" }), JSON.stringify({ ok: true, email: "x" }));
expect("register: no code is issued for a taken address", taken.json.devCode, undefined);
expect("register: confirming a taken address fails like a wrong code", (await client()("POST", "/auth/register/verify", { email: shop.email, code: "000000" })).status, (await client()("POST", "/auth/register/verify", { email: `qa-sec-new-${stamp}@example.test`, code: "000000" })).status);
expect("register: the owner still signs in by SMS", (await smsLogin(client(), shop.phone)).status, 200);
const linkA = (await shop.call("POST", "/records/link", { data: { title: "QA", target: "https://example.test/a" } })).json;
const linkB = (await shop.call("POST", "/records/link", { data: { title: "QA", target: "https://example.test/b" } })).json;
expect("link keys are random, not a sequence", /^l[A-Za-z0-9_-]{12}$/.test(linkA.key) && /^l[A-Za-z0-9_-]{12}$/.test(linkB.key) && linkA.key.slice(0, 6) !== linkB.key.slice(0, 6), true);
const follow = (key) => fetch(`${API}/links/${key}`, { redirect: "manual" }).then((res) => `${res.status} ${res.headers.get("location") ?? ""}`.trim());
expect("link redirects to its target", await follow(linkA.key), "302 https://example.test/a");
expect("link to a script address is not followed", await follow((await shop.call("POST", "/records/link", { data: { title: "QA", target: "javascript:alert(1)" } })).json.key), "404");
const rival = await register("RIVAL", `qa-sec-rival-${stamp}@example.test`);
expect("another company cannot take the same link address", (await rival.call("PUT", `/records/link/${linkA.key}`, { data: { title: "x", target: "https://evil.example.test/" } })).status, 409);
expect("the link still leads to its owner's target", await follow(linkA.key), "302 https://example.test/a");
expect("the owner can still edit its link", (await shop.call("PUT", `/records/link/${linkA.key}`, { data: { title: "QA", target: "https://example.test/a2" } })).status, 200);
await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { paidUntil: day(-1) });
expect("expired company: its links stop redirecting", await follow(linkA.key), "404");
await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { paidUntil: null });
expect("extended company: links work again", await follow(linkA.key), "302 https://example.test/a2");
const apiHeaders = (await fetch(`${API}/health`)).headers;
expect("API answers carry a closed content policy", apiHeaders.get("content-security-policy"), "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");

// 7. Several administrators: only the owner manages them; a second one changes licences but not accounts.
const mateEmail = `qa-sec-admin-${stamp}@example.test`;
expect("customer GET /admin/admins", (await shop.call("GET", "/admin/admins")).status, 401);
const made = await admin.call("POST", "/admin/admins", { email: mateEmail, name: "QA второй" });
expect("owner adds an administrator", made.status, 201);
expect("generated password is long", typeof made.json.password === "string" && made.json.password.length >= 16, true);
expect("same email twice", (await admin.call("POST", "/admin/admins", { email: mateEmail, name: "" })).status, 409);
expect("list has owner and the new one", (await admin.call("GET", "/admin/admins")).json.filter((row) => row.owner || row.email === mateEmail).length, 2);
const ownerId = (await admin.call("GET", "/admin/admins")).json.find((row) => row.owner).id;
expect("owner account is not edited from the panel", (await admin.call("PATCH", `/admin/admins/${ownerId}`, { active: false })).status, 400);
const mate = client();
const mateLogin = { email: mateEmail, password: made.json.password };
const mateSetup = await mate("POST", "/admin/auth/login", mateLogin);
expect("new administrator: must enrol", mateSetup.json.step, "setup");
expect("new administrator: own secret", mateSetup.json.secret !== ownerSecret, true);
expect("new administrator: owner's code does not fit", (await mate("POST", "/admin/auth/login", { ...mateLogin, code: totp(ownerSecret, 1) })).status, 401);
expect("new administrator: signs in", (await mate("POST", "/admin/auth/login", { ...mateLogin, code: totp(mateSetup.json.secret, 0) })).json.step, "done");
expect("new administrator: not the owner", (await mate("GET", "/admin/auth/me")).json.owner, false);
expect("new administrator: sees companies", (await mate("GET", "/admin/tenants")).status, 200);
expect("new administrator: saves a licence", (await mate("PATCH", `/admin/tenants/${shop.tenantId}`, { seatLimit: 7 })).json.seatLimit, 7);
expect("journal names the administrator", JSON.stringify((await shop.call("GET", "/audit-log")).json).includes(mateEmail), true);
expect("new administrator: cannot list accounts", (await mate("GET", "/admin/admins")).status, 403);
expect("new administrator: cannot add accounts", (await mate("POST", "/admin/admins", { email: `qa-sec-x-${stamp}@example.test`, name: "" })).status, 403);
expect("new administrator: cannot disable itself or others", (await mate("PATCH", `/admin/admins/${made.json.admin.id}`, { active: false })).status, 403);
expect("own password: wrong current", (await mate("POST", "/admin/auth/password", { current: "nope-nope-nope", next: `Qa-${stamp}-mate-new-pass` })).status, 400);
expect("own password: too short", (await mate("POST", "/admin/auth/password", { current: made.json.password, next: "short" })).status, 400);
expect("own password: changed", (await mate("POST", "/admin/auth/password", { current: made.json.password, next: `Qa-${stamp}-mate-new-pass` })).status, 200);
expect("own password: session continues", (await mate("GET", "/admin/tenants")).status, 200);
expect("own password: the old one is refused", (await client()("POST", "/admin/auth/login", mateLogin)).status, 401);
expect("owner password is the server's", (await admin.call("POST", "/admin/auth/password", { current: process.env.QA_ADMIN_PASSWORD, next: `Qa-${stamp}-owner-new-pass` })).status, 400);
const reset = await admin.call("PATCH", `/admin/admins/${made.json.admin.id}`, { resetPassword: true, resetTwoFactor: true });
expect("owner resets password and code", reset.status, 200);
expect("reset: open session ends", (await mate("GET", "/admin/tenants")).status, 401);
expect("reset: enrols again", (await client()("POST", "/admin/auth/login", { email: mateEmail, password: reset.json.password })).json.step, "setup");
expect("owner disables", (await admin.call("PATCH", `/admin/admins/${made.json.admin.id}`, { active: false })).json.admin.active, false);
expect("disabled: sign-in refused", (await client()("POST", "/admin/auth/login", { email: mateEmail, password: reset.json.password })).status, 401);
expect("own code reset signs out", (await second2fa("POST", "/admin/auth/two-factor/reset", {})).status, 200);
expect("own code reset: every session ends", (await admin.call("GET", "/admin/tenants")).status, 401);
expect("own code reset: enrols again", (await admin.call("POST", "/admin/auth/login", ownerLogin)).json.step, "setup");
const again = (await admin.call("POST", "/admin/auth/login", ownerLogin)).json.secret;
expect("own code reset: a new secret", again !== ownerSecret, true);
expect("own code reset: signs in", (await admin.call("POST", "/admin/auth/login", { ...ownerLogin, code: totp(again, 0) })).json.step, "done");

// 8. The administrators' own journal: every step above is there, with who did it; only administrators read it.
expect("customer cannot read the admin journal", (await shop.call("GET", "/admin/actions")).status, 401);
expect("disabled administrator cannot read it", (await mate("GET", "/admin/actions")).status, 401);
const actionsRes = await admin.call("GET", "/admin/actions");
expect("admin journal opens", actionsRes.status, 200);
const acts = actionsRes.json?.rows ?? [];
const has = (fn) => acts.some(fn);
expect("journal: newest first", acts.length > 1 && acts[0].at >= acts[acts.length - 1].at, true);
expect("journal: wrong code at sign-in", has((row) => row.action === "login_code_failed" && row.adminEmail === "qa-admin@example.test"), true);
expect("journal: sign-in with enrolment", has((row) => row.action === "login" && row.adminEmail === "qa-admin@example.test" && row.details.includes("привязал")), true);
expect("journal: licence change by the second administrator", has((row) => row.action === "update_licence" && row.adminEmail === mateEmail && row.targetId === shop.tenantId && row.details.includes("мест: 7")), true);
expect("journal: licence change names the company", has((row) => row.action === "update_licence" && row.targetLabel.startsWith("QA-SEC-")), true);
expect("journal: administrator added", has((row) => row.action === "admin_created" && row.targetLabel === mateEmail), true);
expect("journal: password and code reset", has((row) => row.action === "admin_updated" && row.targetLabel === mateEmail && row.details.includes("выдан новый пароль") && row.details.includes("сброшено")), true);
expect("journal: administrator disabled", has((row) => row.action === "admin_updated" && row.details === "отключён"), true);
expect("journal: own password changed", has((row) => row.action === "own_password_changed" && row.adminEmail === mateEmail), true);
expect("journal: own code reset", has((row) => row.action === "own_two_factor_reset" && row.adminEmail === "qa-admin@example.test"), true);
expect("journal: one error closed", has((row) => row.action === "errors_resolved" && row.details.startsWith("закрыта: ")), true);
expect("journal: all errors closed", has((row) => row.action === "errors_resolved" && row.details.startsWith("закрыты все")), true);
expect("journal: no password or secret in it", JSON.stringify(acts).includes(made.json.password) || JSON.stringify(acts).includes(ownerSecret), false);
expect("journal: no route to change it", (await admin.call("PATCH", `/admin/actions/${acts[0]?.id}`, {})).status, 404);

expect("admin logout", (await admin.call("POST", "/admin/auth/logout", {})).status, 200);
expect("after logout", (await admin.call("GET", "/admin/tenants")).status, 401);
const lastOwner = client();
await lastOwner("POST", "/admin/auth/login", { ...ownerLogin, code: totp(again, 1) });
expect("journal: sign-out recorded", ((await lastOwner("GET", "/admin/actions")).json?.rows ?? []).some((row) => row.action === "logout" && row.adminEmail === "qa-admin@example.test"), true);

console.log(results.join("\n"));
console.log(`\n${results.length - failed} ok, ${failed} failed. Tenant: ${shop.tenantId}`);
process.exitCode = failed ? 1 : 0;
