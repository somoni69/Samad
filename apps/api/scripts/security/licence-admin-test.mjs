// Licence enforcement through the admin panel API, on two throwaway companies (names QA-SEC-*).
// Start the API with MAIL_MODE=console, not in production, and a throwaway admin account in its environment:
//   ADMIN_EMAIL=qa-admin@example.test ADMIN_PASSWORD_HASH=<hash of QA_ADMIN_PASSWORD from scripts/admin-password.mjs>
// Usage: QA_ADMIN_PASSWORD=<password> node licence-admin-test.mjs <stamp> [api]
// Remove the companies afterwards with cleanup.sql.
const stamp = process.argv[2];
const API = process.argv[3] ?? "http://localhost:4100/api";
const ORIGIN = "http://localhost:3100";
if (!stamp) throw new Error("usage: node licence-admin-test.mjs <stamp> [api]");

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
  const start = await call("POST", "/auth/register/start", { name: `QA ${label}`, company: `QA-SEC-${label}-${stamp}`, email, password: `Qa-${stamp}-${label}-pass` });
  if (!start.json.devCode) throw new Error(`register ${label}: ${start.status} ${JSON.stringify(start.json)}`);
  const verify = await call("POST", "/auth/register/verify", { email, code: start.json.devCode });
  if (verify.status !== 200) throw new Error(`verify ${label}: ${verify.status}`);
  return { call, tenantId: verify.json.tenant.id, email, password: `Qa-${stamp}-${label}-pass` };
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
expect("admin login", (await admin.call("POST", "/admin/auth/login", { email: "qa-admin@example.test", password: process.env.QA_ADMIN_PASSWORD })).status, 200);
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
const add = (n) => shop.call("POST", "/users", { fullName: `Сотрудник ${n}`, email: `qa-sec-shop-u${n}-${stamp}@example.test`, phone: "", role: "sales_manager", position: "Менеджер", password: `Qa-${stamp}-u${n}-pass` });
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
expect("employee signs in", (await worker("POST", "/auth/login", { email: `qa-sec-shop-u3-${stamp}@example.test`, password: `Qa-${stamp}-u3-pass` })).status, 200);
expect("admin blocks", (await admin.call("PATCH", `/admin/tenants/${shop.tenantId}`, { status: "blocked" })).json.status, "blocked");
expect("live director session after block", (await shop.call("GET", "/leads")).status, 401);
expect("live employee session after block", (await worker("GET", "/auth/me")).status, 401);
const relogin = await client()("POST", "/auth/login", { email: shop.email, password: shop.password });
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
const expiredLogin = await client()("POST", "/auth/login", { email: shop.email, password: shop.password });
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

expect("admin logout", (await admin.call("POST", "/admin/auth/logout", {})).status, 200);
expect("after logout", (await admin.call("GET", "/admin/tenants")).status, 401);

console.log(results.join("\n"));
console.log(`\n${results.length - failed} ok, ${failed} failed. Tenant: ${shop.tenantId}`);
process.exitCode = failed ? 1 : 0;
