// Licence, role and transport checks on the two throwaway companies made by isolation-test.mjs.
// Usage: node licence-test.mjs <api> <stamp>
const API = process.argv[2];
const stamp = process.argv[3];
const ORIGIN = "http://localhost:3100";

function client() {
  let cookie = "";
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(API + path, {
      method,
      headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
    for (const line of res.headers.getSetCookie?.() ?? []) {
      const pair = line.split(";")[0];
      if (pair.includes("session=") && !pair.endsWith("=")) {
        cookie = pair;
        call.cookieLine = line;
      }
    }
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = text.slice(0, 80);
    }
    return { status: res.status, json, headers: res.headers };
  };
  return call;
}
const out = [];
const say = (label, value) => out.push(`${label}: ${value}`);

const b = client();
const c = client();
const cashier = client();
say("login B", (await b("POST", "/auth/login", { email: `qa-sec-b-${stamp}@example.test`, password: `Qa-${stamp}-B-pass` })).status);
say("login C", (await c("POST", "/auth/login", { email: `qa-sec-c-${stamp}@example.test`, password: `Qa-${stamp}-C-pass` })).status);
say("login C cashier", (await cashier("POST", "/auth/login", { email: `qa-sec-c-cashier-${stamp}@example.test`, password: `Qa-${stamp}-cashier` })).status);
say("session cookie flags", c.cookieLine.replace(/=[^;]+/, "=<token>"));

// --- Modules: is a switched-off module really off on the server?
say("module leads off", (await c("POST", "/settings/modules/leads", { enabled: false })).status);
say("  GET /leads with module off", (await c("GET", "/leads")).status);
const me = (await c("GET", "/auth/me")).json;
say("  POST /leads with module off", (await c("POST", "/leads", { clientName: "после отключения", phone: "+992 90 000 00 09", source: "site", projectId: (await c("GET", "/projects")).json?.projects?.[0]?.id ?? (await c("GET", "/projects")).json?.[0]?.id, roomsLabel: "2", budget: 1, managerId: me.employee.id })).status);
say("  tenant re-enables module itself", (await c("POST", "/settings/modules/leads", { enabled: true })).status);

// --- Seats: can a company add accounts without a limit?
let created = 0;
for (let i = 0; i < 6; i += 1) {
  const res = await c("POST", "/users", { fullName: `Место ${i}`, email: `qa-sec-c-seat${i}-${stamp}@example.test`, phone: "", role: "sales_manager", position: "Менеджер", password: `Qa-${stamp}-seat-${i}` });
  if (res.status < 300) created += 1;
}
say("extra users created without a limit", `${created} of 6`);
say("users in company C now", (await c("GET", "/users")).json.length);

// --- Billing fields editable by the customer?
const patch = await c("PATCH", "/tenants/me", { tariffPerUnit: 1, minAnnualFee: 1 });
say("customer sets own tariff/min fee", `${patch.status} -> tariff ${patch.json?.tenant?.tariffPerUnit}, fee ${patch.json?.tenant?.minAnnualFee}`);
say("  status field writable via PATCH", JSON.stringify((await c("PATCH", "/tenants/me", { status: "vip", name: me.tenant.name })).json?.tenant?.status));

// --- Roles inside one company: the cashier against director routes.
for (const [label, method, path, body] of [
  ["cashier GET /users", "GET", "/users"],
  ["cashier POST /users", "POST", "/users", { fullName: "x", email: `x-${stamp}@example.test`, phone: "", role: "director", position: "x", password: "long-enough-pass-1" }],
  ["cashier PATCH /tenants/me", "PATCH", "/tenants/me", { name: "HACK" }],
  ["cashier PUT role matrix", "PUT", "/records/permissions/matrix", { data: { cashier: { users: ["view", "edit", "create"] } } }],
  ["cashier toggle module", "POST", "/settings/modules/leads", { enabled: false }],
  ["cashier GET audit", "GET", "/audit-log"],
  ["cashier GET company sessions", "GET", "/auth/company/sessions"],
  ["cashier GET payroll", "GET", "/payroll"],
  ["cashier GET cash (own area)", "GET", "/cash"],
]) say(label, (await cashier(method, path, body)).status);

// --- Files: a scan uploaded by B, fetched by C.
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const scan = await b("POST", "/files/scans", { dataUrl: png });
say("B uploads passport scan", `${scan.status} ${scan.json?.name ? "name issued" : ""}`);
if (scan.json?.name) {
  say("  C (other company) downloads B's scan by name", (await c("GET", `/files/scans/${scan.json.name}`)).status);
  say("  anonymous downloads it", (await client()("GET", `/files/scans/${scan.json.name}`)).status);
}
say("upload of html as scan", (await b("POST", "/files/scans", { dataUrl: "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==" })).status);
say("upload of svg as facade type", (await b("POST", "/files/scans", { dataUrl: "data:image/svg+xml;base64,PHN2Zy8+" })).status);

// --- Transport: anonymous access, CSRF gate, headers, error shape.
const anon = client();
const routes = ["/users", "/cash", "/clients", "/contracts", "/audit-log", "/settings", "/records/permissions", "/search?q=a", "/payroll", "/reports/summary", "/notifications", "/portal/sessions", "/files/scans/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png", "/documents/contract/x"];
const open = [];
for (const path of routes) {
  const res = await anon("GET", path);
  if (res.status !== 401) open.push(`${path}=${res.status}`);
}
say("protected GET routes open without a session", open.length ? open.join(", ") : "none (all 401)");
say("POST from a foreign Origin with a valid cookie", (await c("POST", "/settings/modules/leads", { enabled: true }, { origin: "https://evil.example" })).status);
const preflight = await fetch(API + "/cash", { method: "OPTIONS", headers: { origin: "https://evil.example", "access-control-request-method": "POST" } });
say("CORS allow-origin for a foreign site", preflight.headers.get("access-control-allow-origin") ?? "absent");
const head = (await anon("GET", "/health")).headers;
say("headers", ["x-content-type-options", "x-frame-options", "referrer-policy", "strict-transport-security", "content-security-policy", "x-powered-by", "cache-control"].map((name) => `${name}=${head.get(name) ?? "-"}`).join("; "));
say("health body", JSON.stringify((await anon("GET", "/health")).json));
const bad = await c("POST", "/cash", { type: "income", accountId: "x' OR 1=1 --", amount: "1", currency: "TJS", purpose: "x", txDate: "2026-01-01", evil: "<script>" });
say("malformed body / injection string", `${bad.status} ${JSON.stringify(bad.json).slice(0, 140)}`);
const huge = await c("POST", "/clients", { fullName: "A".repeat(200_000), phone: "+992 90 000 00 00" });
say("200k-char name accepted", huge.status);
if (huge.status < 300) await c("DELETE", `/clients/${huge.json?.id ?? huge.json?.client?.id}`);
const wrong = [];
for (let i = 0; i < 12; i += 1) wrong.push((await client()("POST", "/auth/login", { email: `qa-sec-b-cashier-${stamp}@example.test`, password: "wrong-password" })).status);
say("12 wrong passwords in a row", wrong.join(","));
say("register with an existing email", JSON.stringify((await client()("POST", "/auth/register/start", { name: "x", company: "x", email: `qa-sec-b-${stamp}@example.test`, password: "long-enough-pass-1" })).json).slice(0, 120));
console.log(out.join("\n"));
