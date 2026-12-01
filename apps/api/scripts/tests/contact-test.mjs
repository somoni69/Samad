// Closed registration, «Связаться с менеджером» and a company connected from the admin panel.
// Run against an API started WITHOUT SELF_REGISTRATION=open, with SMS_MODE=console (codes come back as devCode),
// not in production, and a throwaway admin account whose second factor is not enrolled yet:
//   ADMIN_EMAIL=qa-admin@example.test ADMIN_PASSWORD_HASH=<hash of QA_ADMIN_PASSWORD>
// Usage: QA_ADMIN_PASSWORD=<password> node contact-test.mjs <stamp> [api]
// `pnpm test` runs it on a scratch database; on a working database remove the QA-CONTACT-* companies afterwards.

const stamp = process.argv[2];

// Staff sign in by phone and an SMS code: every account in a run needs its own Tajik number.
let phoneSeq = 0;
const phoneBase = String(Date.now()).slice(-5);
const qaPhone = () => `+992 77${phoneBase}${String((phoneSeq += 1) % 100).padStart(2, "0")}`;
const API = process.argv[3] ?? "http://localhost:4100/api";
const ORIGIN = "http://localhost:3100";
if (!stamp) throw new Error("usage: node contact-test.mjs <stamp> [api]");

function client() {
  let cookie = "";
  return async (method, path, body, headers = {}) => {
    const res = await fetch(API + path, {
      method,
      headers: { "content-type": "application/json", origin: ORIGIN, ...headers, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const line of res.headers.getSetCookie?.() ?? []) {
      const pair = line.split(";")[0];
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


const results = [];
let failed = 0;
function expect(label, actual, wanted) {
  const ok = Array.isArray(wanted) ? wanted.includes(actual) : actual === wanted;
  if (!ok) failed += 1;
  results.push(`${ok ? "ok  " : "FAIL"} ${label}: ${JSON.stringify(actual)}${ok ? "" : ` (ждали ${JSON.stringify(wanted)})`}`);
}

const anyone = client();

// 1. Self-registration is closed at every step, with a sentence that points to the request form.
const start = await anyone("POST", "/auth/register/start", { name: "QA", company: `QA-CONTACT-SELF-${stamp}`, email: `qa-contact-self-${stamp}@example.test`, phone: qaPhone() });
expect("register/start closed", start.status, 403);
expect("register/start says why", typeof start.json?.message === "string" && start.json.message.includes("заявку"), true);
expect("register/start: no code issued", start.json?.devCode, undefined);
expect("register/verify closed", (await anyone("POST", "/auth/register/verify", { email: `qa-contact-self-${stamp}@example.test`, code: "123456" })).status, 403);

// 2. The request form: saved, validated, a bot trap, limited per phone.
const phoneA = `+992 90 ${String(Date.now()).slice(-3)} 12 34`;
const request = { name: "QA Заказчик", phone: phoneA, company: `QA-CONTACT-A-${stamp}`, email: `qa-contact-a-${stamp}@example.test`, comment: "Два ЖК, 300 квартир", source: "/crm/contact?utm=x" };
expect("request accepted", (await anyone("POST", "/contact-requests", request)).status, 201);
expect("request: phone with letters refused", (await anyone("POST", "/contact-requests", { ...request, phone: "abc" })).status, 400);
expect("request: too few digits refused", (await anyone("POST", "/contact-requests", { ...request, phone: "+992 12" })).status, 400);
expect("request: bad email refused", (await anyone("POST", "/contact-requests", { ...request, email: "nope" })).status, 400);
expect("request: no name refused", (await anyone("POST", "/contact-requests", { ...request, name: "" })).status, 400);
expect("request: long comment refused", (await anyone("POST", "/contact-requests", { ...request, comment: "x".repeat(1001) })).status, 400);
const trap = await anyone("POST", "/contact-requests", { ...request, phone: "+992 93 000 00 01", company: `QA-CONTACT-BOT-${stamp}`, website: "http://spam.example" });
expect("bot trap: same answer", trap.status, 201);
expect("request: second from the same phone", (await anyone("POST", "/contact-requests", { ...request, comment: "повтор" })).status, 201);
expect("request: third from the same phone", (await anyone("POST", "/contact-requests", { ...request, comment: "повтор 2" })).status, 201);
expect("request: fourth from the same phone is cut off", (await anyone("POST", "/contact-requests", { ...request, comment: "повтор 3" })).status, 429);

// 3. Only an administrator reads the requests.
expect("anyone cannot list requests", (await anyone("GET", "/admin/requests")).status, 401);
expect("anyone cannot create a company", (await anyone("POST", "/admin/tenants", { company: "X", directorName: "X", directorEmail: "x@example.test" })).status, 401);

const admin = client();
const ownerLogin = { email: "qa-admin@example.test", password: process.env.QA_ADMIN_PASSWORD };
expect("admin signs in", (await admin("POST", "/admin/auth/login", ownerLogin)).json?.ok, true);

const listed = await admin("GET", "/admin/requests");
expect("admin lists requests", listed.status, 200);
const mine = (listed.json?.rows ?? []).filter((row) => row.company === request.company);
expect("all three requests of the phone are there", mine.length, 3);
expect("bot request is not stored", (listed.json?.rows ?? []).some((row) => row.company === `QA-CONTACT-BOT-${stamp}`), false);
const first = mine[mine.length - 1];
expect("request keeps its fields", [first?.name, first?.phone, first?.email, first?.comment, first?.status].join("|"), ["QA Заказчик", phoneA, request.email, "Два ЖК, 300 квартир", "new"].join("|"));
expect("source without the query string", first?.source, "/crm/contact");
expect("open count counts new requests", listed.json?.open >= 3, true);

const inWork = await admin("PATCH", `/admin/requests/${first.id}`, { status: "in_work", note: "Позвонил, встреча в четверг" });
expect("take into work", [inWork.status, inWork.json?.status, inWork.json?.note, inWork.json?.handledBy].join("|"), ["200", "in_work", "Позвонил, встреча в четверг", "qa-admin@example.test"].join("|"));
expect("unknown status refused", (await admin("PATCH", `/admin/requests/${first.id}`, { status: "lost" })).status, 400);
expect("unknown request", (await admin("PATCH", "/admin/requests/req-nope", { status: "done" })).status, 404);
expect("reject a duplicate", (await admin("PATCH", `/admin/requests/${mine[0].id}`, { status: "rejected" })).json?.status, "rejected");

// 4. The administrator connects the company from the request; the director signs in with an SMS code.
const directorEmail = `qa-contact-director-${stamp}@example.test`;
const directorPhone = qaPhone();
expect("company needs a valid director email", (await admin("POST", "/admin/tenants", { company: "X", directorName: "X", directorEmail: "nope", directorPhone: qaPhone() })).status, 400);
expect("company needs a director phone", (await admin("POST", "/admin/tenants", { company: "X", directorName: "X", directorEmail: `qa-contact-x-${stamp}@example.test`, directorPhone: "12" })).status, 400);
const created = await admin("POST", "/admin/tenants", { company: request.company, city: "Худжанд", directorName: "QA Директор", directorEmail, directorPhone, requestId: first.id });
expect("company created", created.status, 201);
expect("no code in the answer", created.json?.devCode, undefined);
const tenantId = created.json?.tenantId;
expect("same email twice", (await admin("POST", "/admin/tenants", { company: "Y", directorName: "Y", directorEmail, directorPhone: qaPhone() })).status, 409);
expect("same phone twice", (await admin("POST", "/admin/tenants", { company: "Y", directorName: "Y", directorEmail: `qa-contact-y-${stamp}@example.test`, directorPhone })).status, 409);
expect("unknown request id", (await admin("POST", "/admin/tenants", { company: "Z", directorName: "Z", directorEmail: `qa-contact-z-${stamp}@example.test`, directorPhone: qaPhone(), requestId: "req-nope" })).status, 404);

const afterCreate = (await admin("GET", "/admin/requests")).json?.rows ?? [];
const closed = afterCreate.find((row) => row.id === first.id);
expect("request closed as connected", [closed?.status, closed?.tenantId].join("|"), ["done", tenantId].join("|"));

const tenants = (await admin("GET", "/admin/tenants")).json ?? [];
const row = tenants.find((item) => item.id === tenantId);
expect("company in the list", row?.name, request.company);
expect("city kept", row?.city, "Худжанд");
expect("director can sign in", [row?.director, row?.directorReady].join("|"), [directorEmail, "true"].join("|"));
expect("starts on the trial licence", row?.packages?.length === 4 && row?.seatLimit === 3 && typeof row?.paidUntil === "string", true);

const director = client();
expect("wrong SMS code refused", (await director("POST", "/auth/sms/verify", { phone: directorPhone, code: "000000" })).status, 400);
const sent = await director("POST", "/auth/sms/request", { phone: directorPhone });
expect("code sent by SMS", [sent.status, typeof sent.json?.devCode === "string" && /^\d{6}$/.test(sent.json.devCode)].join("|"), "200|true");
expect("unknown number answers the same", JSON.stringify(Object.keys((await client()("POST", "/auth/sms/request", { phone: qaPhone() })).json ?? {})), JSON.stringify(["ok"]));
expect("director signs in with the code", (await director("POST", "/auth/sms/verify", { phone: directorPhone, code: sent.json?.devCode })).status, 200);
expect("the code works once", (await client()("POST", "/auth/sms/verify", { phone: directorPhone, code: sent.json?.devCode })).status, 400);
const me = (await director("GET", "/auth/me")).json;
expect("director is in the new company", [me?.role, me?.tenant?.id].join("|"), ["director", tenantId].join("|"));
const cash = (await director("GET", "/cash")).json;
expect("company has the starting accounts and categories", [cash?.accounts?.length, cash?.categories?.length, cash?.rates?.length].join("|"), "4|8|1");
const journal = JSON.stringify((await director("GET", "/audit-log")).json);
expect("company journal starts with the connection", journal.includes("create_company"), true);
expect("company journal has the SMS sign-in", journal.includes("sign_in_sms"), true);

// 4b. Until the SMS gateway is connected, login and password: the director's password is shown once to the admin.
const directorPassword = created.json?.directorPassword;
expect("director password handed to the admin", typeof directorPassword === "string" && directorPassword.length >= 12, true);
expect("password login: wrong password", (await client()("POST", "/auth/login", { login: directorEmail, password: "wrong-password" })).status, 401);
expect("password login: unknown login answers the same", (await client()("POST", "/auth/login", { login: `qa-contact-nobody-${stamp}@example.test`, password: "wrong-password" })).status, 401);
const byEmail = client();
expect("password login: by e-mail", (await byEmail("POST", "/auth/login", { login: directorEmail.toUpperCase(), password: directorPassword })).json?.user?.role, "director");
const byPhone = client();
expect("password login: by phone", (await byPhone("POST", "/auth/login", { login: directorPhone, password: directorPassword })).json?.tenant?.id, tenantId);
expect("password login: session works", (await byPhone("GET", "/auth/me")).json?.tenant?.id, tenantId);
expect("change password: wrong current", (await byPhone("POST", "/auth/password", { current: "nope-nope", next: `Qa-${stamp}-new` })).status, 401);
expect("change password: too short", (await byPhone("POST", "/auth/password", { current: directorPassword, next: "short" })).status, 400);
expect("change password: done", (await byPhone("POST", "/auth/password", { current: directorPassword, next: `Qa-${stamp}-new` })).status, 200);
expect("change password: this session stays", (await byPhone("GET", "/auth/me")).status, 200);
expect("change password: other sessions end", (await byEmail("GET", "/auth/me")).status, 401);
expect("change password: the old one is refused", (await client()("POST", "/auth/login", { login: directorPhone, password: directorPassword })).status, 401);
expect("change password: the new one signs in", (await client()("POST", "/auth/login", { login: directorPhone, password: `Qa-${stamp}-new` })).status, 200);
const staffPhone = qaPhone();
const staff = await byPhone("POST", "/users", { fullName: "QA Кассир", email: `qa-contact-cashier-${stamp}@example.test`, phone: staffPhone, role: "cashier", position: "Кассир", password: `Qa-${stamp}-cash` });
expect("employee created with a password", staff.status, 201);
expect("employee signs in by phone and password", (await client()("POST", "/auth/login", { login: staffPhone, password: `Qa-${stamp}-cash` })).json?.user?.role, "cashier");
const noPassword = qaPhone();
const silent = await byPhone("POST", "/users", { fullName: "QA Прораб", email: `qa-contact-foreman-${stamp}@example.test`, phone: noPassword, role: "foreman", position: "Прораб" });
expect("employee without a password", silent.status, 201);
expect("no password: password login refused", (await client()("POST", "/auth/login", { login: noPassword, password: "" })).status, 400);
expect("no password: any password refused", (await client()("POST", "/auth/login", { login: noPassword, password: "anything-at-all" })).status, 401);
const silentId = silent.json?.id ?? silent.json?.user?.id;
expect("director sets a password", (await byPhone("POST", `/users/${silentId}/password`, { password: `Qa-${stamp}-fore` })).status, 200);
expect("set password: signs in", (await client()("POST", "/auth/login", { login: noPassword, password: `Qa-${stamp}-fore` })).status, 200);

// 4a. A manager of Samad works with connection requests and companies: no failures, journal or accounts.
const managerEmail = `qa-contact-manager-${stamp}@example.test`;
const made = await admin("POST", "/admin/admins", { email: managerEmail, name: "QA Менеджер", role: "manager" });
expect("owner adds a manager", [made.status, made.json?.admin?.role].join("|"), "201|manager");
expect("unknown role refused", (await admin("POST", "/admin/admins", { email: `qa-contact-boss-${stamp}@example.test`, name: "x", role: "boss" })).status, 400);
const manager = client();
const managerLogin = { email: managerEmail, password: made.json?.password };
expect("manager signs in", (await manager("POST", "/admin/auth/login", managerLogin)).json?.ok, true);
expect("manager: role in /auth/me", (await manager("GET", "/admin/auth/me")).json?.role, "manager");
expect("manager reads requests", (await manager("GET", "/admin/requests")).status, 200);
const middle = mine[1];
expect("manager takes a request into work", (await manager("PATCH", `/admin/requests/${middle.id}`, { status: "in_work" })).json?.status, "in_work");
expect("manager reads companies", (await manager("GET", "/admin/tenants")).status, 200);
const managerSeats = await manager("PATCH", `/admin/tenants/${tenantId}`, { seatLimit: 7 });
expect("manager changes a licence", [managerSeats.status, managerSeats.json?.seatLimit].join("|"), "200|7");
await manager("PATCH", `/admin/tenants/${tenantId}`, { seatLimit: 3 });
for (const [label, method, path, body] of [
  ["failures", "GET", "/admin/errors"],
  ["journal", "GET", "/admin/actions"],
  ["accounts", "GET", "/admin/admins"],
  ["add an account", "POST", "/admin/admins", { email: `qa-contact-m2-${stamp}@example.test`, name: "x" }],
]) expect(`manager: no ${label}`, (await manager(method, path, body)).status, 403);
const managerCompany = await manager("POST", "/admin/tenants", { company: `QA-CONTACT-M-${stamp}`, directorName: "QA Директор М", directorEmail: `qa-contact-m-director-${stamp}@example.test`, directorPhone: qaPhone(), requestId: middle.id });
expect("manager connects a company from the request", managerCompany.status, 201);
expect("request closed by the manager", ((await manager("GET", "/admin/requests")).json?.rows ?? []).find((row) => row.id === middle.id)?.handledBy, managerEmail);
expect("owner turns the manager into an administrator", (await admin("PATCH", `/admin/admins/${made.json?.admin?.id}`, { role: "admin" })).json?.admin?.role, "admin");
expect("now the journal opens", (await manager("GET", "/admin/actions")).status, 200);

// 5. The administrators' journal has every step.
const acts = (await admin("GET", "/admin/actions")).json?.rows ?? [];
expect("journal: company connected", acts.some((item) => item.action === "company_created" && item.targetId === tenantId && item.details.includes(directorPhone)), true);
expect("journal: manager connected a company", acts.some((item) => item.action === "company_created" && item.adminEmail === managerEmail), true);
expect("journal: request taken into work", acts.some((item) => item.action === "request_updated" && item.targetId === first.id && item.details.includes("в работе")), true);
expect("journal: no code in it", JSON.stringify(acts).includes(sent.json?.devCode), false);

console.log(results.join("\n"));
console.log(`\n${results.length - failed} ok, ${failed} failed. Tenant: ${tenantId}`);
process.exitCode = failed ? 1 : 0;
