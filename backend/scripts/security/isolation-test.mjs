// Cross-tenant isolation test. Two throwaway companies: B (victim) and C (attacker).
// C calls every route that takes an id with B's ids, and tries to reference B's rows from its own documents.
// Nothing here touches a real tenant. Usage: node isolation-test.mjs http://localhost:4100/api
const API = process.argv[2] ?? "http://localhost:4100/api";
const ORIGIN = process.argv[3] ?? "http://localhost:3100";
const stamp = Date.now().toString(36);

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
const today = new Date().toISOString().slice(0, 10);

function client() {
  let cookie = "";
  return async function call(method, path, body) {
    const res = await fetch(API + path, {
      method,
      headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
    const set = res.headers.getSetCookie?.() ?? [];
    for (const line of set) {
      const pair = line.split(";")[0];
      if (pair.includes("session=") && !pair.endsWith("=")) cookie = pair;
    }
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = text.slice(0, 120);
    }
    return { status: res.status, json };
  };
}

async function register(tag) {
  const call = client();
  const email = `qa-sec-${tag}-${stamp}@example.test`;
  const start = await call("POST", "/auth/register/start", { name: `QA ${tag}`, company: `QA-SEC-${tag}-${stamp}`, email, phone: qaPhone() });
  if (start.status !== 200 || !start.json.devCode) throw new Error(`register ${tag}: ${start.status} ${JSON.stringify(start.json)}`);
  const verify = await call("POST", "/auth/register/verify", { email, code: start.json.devCode });
  if (verify.status !== 200) throw new Error(`verify ${tag}: ${verify.status} ${JSON.stringify(verify.json)}`);
  return { call, email, tenantId: verify.json.tenant.id, userId: verify.json.user.id };
}

const must = (res, what) => {
  if (res.status >= 300) throw new Error(`setup ${what}: ${res.status} ${JSON.stringify(res.json).slice(0, 300)}`);
  return res.json;
};
const idOf = (json) => json?.id ?? json?.row?.id ?? json?.user?.id ?? json?.lead?.id ?? json?.client?.id ?? json?.project?.id ?? json?.unit?.id ?? json?.task?.id ?? json?.order?.id ?? json?.contract?.id;

async function seed(t, label) {
  const { call } = t;
  const out = {};
  const me = must(await call("GET", "/auth/me"), "me");
  out.employeeId = me.employee.id;
  const cash = must(await call("GET", "/cash"), "cash");
  out.accounts = cash.accounts;
  out.categories = cash.categories;
  out.rates = cash.rates ?? cash.exchangeRates ?? [];
  out.cashTjs = cash.accounts.find((a) => a.type === "cash" && a.currency === "TJS");
  out.bankTjs = cash.accounts.find((a) => a.type === "bank" && a.currency === "TJS");
  out.cashUsd = cash.accounts.find((a) => a.type === "cash" && a.currency === "USD");
  out.incomeCat = cash.categories.find((c) => c.kind === "income");
  out.expenseCat = cash.categories.find((c) => c.kind === "expense");
  const settings = must(await call("GET", "/settings"), "settings");
  out.rule = settings.rules[0];
  out.sms = settings.smsTemplates[0];

  out.project = idOf(must(await call("POST", "/projects", { name: `ЖК ${label}`, address: "ул. Тестовая, 1" }), "project"));
  const blockRes = must(await call("POST", `/projects/${out.project}/blocks`, { name: "А", floors: 2, entrances: 1 }), "block");
  out.block = idOf(blockRes) ?? blockRes.block?.id;
  must(await call("POST", "/units/import", { blockId: out.block, rows: [1, 2, 3].map((n) => ({ entrance: 1, floor: 1, unitNumber: `${n}`, category: "apartment", rooms: 2, areaSqm: 50, pricePerSqm: 1000, currency: "USD" })) }), "units");
  const units = must(await call("GET", "/units"), "units list");
  const list = Array.isArray(units) ? units : units.units ?? [];
  out.units = list.filter((u) => u.blockId === out.block).map((u) => u.id);
  out.client = idOf(must(await call("POST", "/clients", { fullName: `Клиент ${label}`, phone: "+992 90 111 22 33" }), "client"));
  out.lead = idOf(must(await call("POST", "/leads", { clientName: `Лид ${label}`, phone: "+992 90 222 33 44", source: "site", projectId: out.project, roomsLabel: "2 ком.", budget: 1000, managerId: out.employeeId }), "lead"));
  out.counterparty = idOf(must(await call("POST", "/counterparties", { name: `Поставщик ${label}`, inn: "123456789", contact: "Имя", phone: "+992 90 000 00 00", specialty: "цемент" }), "counterparty"));
  out.employee2 = idOf(must(await call("POST", "/employees", { fullName: `Сотрудник ${label}`, position: "Мастер", department: "Стройка", phone: "+992 90 555 66 77", salaryTjs: 1000 }), "employee"));
  must(await call("POST", "/payroll/accrue", { period: today.slice(0, 7) }), "payroll accrue");
  out.payrollRow = must(await call("GET", "/payroll"), "payroll").find((row) => row.employeeId === out.employee2)?.id;
  out.task = idOf(must(await call("POST", "/tasks", { title: `Задача ${label}`, category: "reminder", bucket: "today" }), "task"));
  out.stock = idOf(must(await call("POST", "/warehouse/stocks", { projectId: out.project, material: "Цемент", unit: "т", quantity: 10, avgPriceUsd: 10, avgPriceTjs: 100 }), "stock"));
  out.requisition = idOf(must(await call("POST", "/warehouse/requisitions", { type: "writeoff", fromProjectId: out.project, toLabel: "Блок А", material: "Цемент", unit: "т", quantity: 1 }), "requisition"));
  out.asset = idOf(must(await call("POST", "/assets", { name: "Ноутбук", inventoryNo: `INV-${label}`, molId: out.employeeId, location: "Офис", projectId: null, bookValueTjs: 100, depreciationTjs: 0 }), "asset"));
  out.cashOrder = idOf(must(await call("POST", "/cash", { type: "income", accountId: out.cashTjs.id, categoryId: out.incomeCat.id, amount: 500, currency: "TJS", purpose: "тест", txDate: today }), "cash order"));
  out.work = idOf(must(await call("POST", "/construction", { blockId: out.block, stageName: "Фундамент", plannedStart: today, plannedEnd: today }), "work"));
  out.contract = idOf(must(await call("POST", "/contracts", { unitId: out.units[0], clientId: out.client, managerId: out.employeeId, downPayment: 0, installmentCount: 2, firstDue: today }), "contract"));
  const invoice = await call("POST", "/invoices", { projectId: out.project, counterpartyId: out.counterparty, supplierDoc: "N-1", settlement: "debt", currency: "TJS", date: today, material: "Песок", unit: "т", quantity: 1, price: 10 });
  out.invoice = invoice.status < 300 ? idOf(invoice.json) ?? invoice.json.invoice?.id : null;
  const user = must(await call("POST", "/users", { fullName: `Кассир ${label}`, email: `qa-sec-${label.toLowerCase()}-cashier-${stamp}@example.test`, phone: qaPhone(), role: "cashier", position: "Кассир" }), "user");
  out.user2 = idOf(user);
  const request = await call("POST", "/housing/requests", { unitId: out.units[0], text: "течёт кран", phone: "+992 90 000 00 01" });
  out.housingRequest = request.status < 300 ? idOf(request.json) ?? request.json.request?.id : null;
  // Each company has its own link address: a key already owned by another company is refused (checked in licence-admin-test).
  must(await call("PUT", `/records/link/qa-link-${label.toLowerCase()}-${stamp}`, { data: { target: "https://example.test/" } }), "record");
  // A delivered block brings utilities charges: the last step, so nothing above meets a commissioned block.
  must(await call("POST", `/projects/blocks/${out.block}/commission`, {}), "commission");
  must(await call("POST", "/housing/accrue", { period: today.slice(0, 7), tariff: 2 }), "housing accrue");
  out.charge = must(await call("GET", "/housing"), "housing").charges[0]?.id;
  return out;
}

async function snapshot(call) {
  const paths = ["/projects", "/units", "/clients", "/leads", "/counterparties", "/employees", "/tasks", "/warehouse", "/assets", "/cash", "/contracts", "/payments", "/construction", "/housing", "/payroll", "/users", "/settings", "/records/link", "/schedule-items"];
  const data = {};
  for (const path of paths) data[path] = JSON.stringify((await call("GET", path)).json);
  return data;
}

const b = await register("B");
const c = await register("C");
const B = await seed(b, "B");
const C = await seed(c, "C");
const before = await snapshot(b.call);
const beforeC = await snapshot(c.call);

const findings = [];
const log = [];
async function attack(name, method, path, body) {
  const res = await c.call(method, path, body);
  const leaked = res.status < 300;
  log.push(`${leaked ? "!!" : "ok"} ${res.status} ${method} ${path.replace(/[a-z]+-[0-9a-f-]{8,}/g, ":id")}  ${name}`);
  if (leaked) findings.push({ name, method, path, status: res.status, body: JSON.stringify(res.json).slice(0, 200) });
  return res;
}

// 1. Direct object references: C uses B's ids on every :id route.
const reason = { reason: "проверка изоляции" };
await attack("project patch", "PATCH", `/projects/${B.project}`, { name: "HACK" });
await attack("project units read", "GET", `/projects/${B.project}/units`);
await attack("project add block", "POST", `/projects/${B.project}/blocks`, { name: "X", floors: 1, entrances: 1 });
await attack("project delete", "DELETE", `/projects/${B.project}`);
await attack("block patch", "PATCH", `/projects/blocks/${B.block}`, { name: "HACK" });
for (const [suffix, body] of [["commission", {}], ["facade", { dataUrl: null }], ["facade-fit", { top: 0, bottom: 1 }], ["foreman", { employeeId: null }], ["planned-budget", { plannedBudgetTjs: 1 }], ["show-progress", { value: true }], ["verify", {}]]) {
  await attack(`block ${suffix}`, "POST", `/projects/blocks/${B.block}/${suffix}`, body);
}
await attack("block typical schedule", "POST", `/construction/blocks/${B.block}/typical`, {});
await attack("block delete", "DELETE", `/projects/blocks/${B.block}`);
await attack("unit patch", "PATCH", `/units/${B.units[1]}`, { rooms: 9 });
await attack("unit book", "POST", `/units/${B.units[1]}/book`, {});
await attack("unit delete", "DELETE", `/units/${B.units[2]}`);
await attack("client patch", "PATCH", `/clients/${B.client}`, { fullName: "HACK" });
await attack("client delete", "DELETE", `/clients/${B.client}`);
await attack("portal access for foreign client", "POST", `/portal/clients/${B.client}/access`, {});
await attack("portal close foreign", "POST", `/portal/sessions/${B.client}/close`, {});
await attack("lead patch", "PATCH", `/leads/${B.lead}`, { clientName: "HACK" });
await attack("lead note", "POST", `/leads/${B.lead}/notes`, { text: "HACK" });
await attack("lead stage", "POST", `/leads/${B.lead}/stage`, { stage: "lost" });
await attack("lead delete", "DELETE", `/leads/${B.lead}`);
await attack("counterparty patch", "PATCH", `/counterparties/${B.counterparty}`, { name: "HACK" });
await attack("counterparty delete", "DELETE", `/counterparties/${B.counterparty}`);
await attack("employee patch", "PATCH", `/employees/${B.employee2}`, { fullName: "HACK" });
await attack("employee delete", "DELETE", `/employees/${B.employee2}`);
await attack("payroll row patch", "PATCH", `/payroll/${B.payrollRow}`, { bonus: 1 });
await attack("payroll row pay", "POST", `/payroll/${B.payrollRow}/pay`, { accountId: C.bankTjs.id });
await attack("payroll row delete", "DELETE", `/payroll/${B.payrollRow}`);
await attack("payroll pay from foreign account", "POST", `/payroll/${C.payrollRow}/pay`, { accountId: B.bankTjs.id });
await attack("payroll month from foreign account", "POST", "/payroll/pay-period", { period: today.slice(0, 7), accountId: B.bankTjs.id });
await attack("task patch", "PATCH", `/tasks/${B.task}`, { title: "HACK" });
await attack("task assignee", "POST", `/tasks/${B.task}/assignee`, { assigneeId: C.employeeId });
await attack("task bucket", "POST", `/tasks/${B.task}/bucket`, { bucket: "later" });
await attack("task toggle", "POST", `/tasks/${B.task}/toggle`, {});
await attack("task delete", "DELETE", `/tasks/${B.task}`);
await attack("stock patch", "PATCH", `/warehouse/stocks/${B.stock}`, { quantity: 0 });
await attack("stock delete", "DELETE", `/warehouse/stocks/${B.stock}`);
await attack("requisition patch", "PATCH", `/warehouse/requisitions/${B.requisition}`, { type: "writeoff", fromProjectId: C.project, toLabel: "x", material: "Цемент", unit: "т", quantity: 1 });
await attack("requisition issue", "POST", `/warehouse/requisitions/${B.requisition}/issue`, {});
await attack("requisition cancel", "POST", `/warehouse/requisitions/${B.requisition}/cancel`, {});
await attack("requisition delete", "DELETE", `/warehouse/requisitions/${B.requisition}`);
await attack("asset patch", "PATCH", `/assets/${B.asset}`, { name: "HACK" });
await attack("asset delete", "DELETE", `/assets/${B.asset}`);
await attack("cash order patch", "PATCH", `/cash/${B.cashOrder}`, { purpose: "HACK" });
await attack("cash order liquidate", "POST", `/cash/${B.cashOrder}/liquidate`, reason);
await attack("account patch", "PATCH", `/cash/accounts/${B.cashTjs.id}`, { name: "HACK" });
await attack("account delete", "DELETE", `/cash/accounts/${B.cashUsd.id}`);
await attack("category patch", "PATCH", `/cash/categories/${B.incomeCat.id}`, { name: "HACK" });
await attack("category delete", "DELETE", `/cash/categories/${B.expenseCat.id}`);
if (B.rates[0]) {
  await attack("rate patch", "PATCH", `/cash/rates/${B.rates[0].id}`, { buyUsdToTjs: 1 });
  await attack("rate delete", "DELETE", `/cash/rates/${B.rates[0].id}`);
}
await attack("contract read", "GET", `/contracts/${B.contract}`);
await attack("contract terminate", "POST", `/contracts/${B.contract}/terminate`, reason);
for (const kind of ["contract", "cash", "requisition", "reconciliation", "payroll", "receipt"]) {
  const id = { contract: B.contract, cash: B.cashOrder, requisition: B.requisition, reconciliation: B.counterparty, payroll: B.payrollRow, receipt: B.charge }[kind];
  await attack(`document ${kind}`, "GET", `/documents/${kind}/${id}?format=pdf`);
}
await attack("work patch", "PATCH", `/construction/${B.work}`, { stageName: "HACK" });
await attack("work move", "POST", `/construction/${B.work}/move`, { deltaDays: 5 });
await attack("work progress", "POST", `/construction/${B.work}/progress`, { progressPct: 50 });
await attack("work delete", "DELETE", `/construction/${B.work}`);
if (B.invoice) {
  await attack("invoice patch", "PATCH", `/invoices/${B.invoice}`, { note: "HACK" });
  await attack("invoice liquidate", "POST", `/invoices/${B.invoice}/liquidate`, reason);
}
if (B.housingRequest) {
  await attack("housing request patch", "PATCH", `/housing/requests/${B.housingRequest}`, { text: "HACK" });
  await attack("housing request close", "POST", `/housing/requests/${B.housingRequest}/close`, {});
  await attack("housing request delete", "DELETE", `/housing/requests/${B.housingRequest}`);
}
await attack("housing charge pay", "POST", `/housing/charges/${B.charge}/pay`, { amount: 1, accountId: C.cashTjs.id });
await attack("housing charge patch", "PATCH", `/housing/charges/${B.charge}`, { tariff: 1 });
await attack("housing charge delete", "DELETE", `/housing/charges/${B.charge}`);
await attack("housing pay into foreign account", "POST", `/housing/charges/${C.charge}/pay`, { amount: 1, accountId: B.cashTjs.id });
await attack("user patch", "PATCH", `/users/${B.user2}`, { role: "director" });
await attack("user password reset", "POST", `/users/${B.user2}/password`, { password: `Hack-${stamp}-pass` });
await attack("user invite", "POST", `/users/${B.user2}/invite`, {});
await attack("user delete", "DELETE", `/users/${B.user2}`);
await attack("director password reset", "POST", `/users/${b.userId}/password`, { password: `Hack-${stamp}-pass` });
await attack("rule update", "POST", `/settings/rules/${B.rule.id}`, { active: false });
await attack("sms patch", "PATCH", `/settings/sms-templates/${B.sms.id}`, { name: "HACK" });
await attack("sms delete", "DELETE", `/settings/sms-templates/${B.sms.id}`);
const bSessions = (await b.call("GET", "/auth/sessions")).json.sessions ?? [];
if (bSessions[0]) await attack("session revoke", "DELETE", `/auth/sessions/${bSessions[0].id}`);

// 2. Foreign references inside C's own documents: B's account, unit, client, project...
await attack("cash order into foreign account", "POST", "/cash", { type: "expense", accountId: B.cashTjs.id, categoryId: C.expenseCat.id, amount: 100, currency: "TJS", purpose: "HACK", txDate: today });
await attack("cash order with foreign category", "POST", "/cash", { type: "income", accountId: C.cashTjs.id, categoryId: B.incomeCat.id, amount: 1, currency: "TJS", purpose: "HACK", txDate: today });
await attack("cash order with foreign counterparty", "POST", "/cash", { type: "income", accountId: C.cashTjs.id, categoryId: C.incomeCat.id, counterpartyId: B.counterparty, amount: 1, currency: "TJS", purpose: "HACK", txDate: today });
await attack("cash order with foreign project", "POST", "/cash", { type: "income", accountId: C.cashTjs.id, categoryId: C.incomeCat.id, projectId: B.project, amount: 1, currency: "TJS", purpose: "HACK", txDate: today });
await attack("transfer into foreign account", "POST", "/cash", { type: "transfer", accountId: C.cashTjs.id, counterAccountId: B.bankTjs.id, amount: 100, currency: "TJS", purpose: "HACK", txDate: today });
await attack("exchange into foreign account", "POST", "/cash", { type: "exchange", accountId: C.cashTjs.id, counterAccountId: B.cashUsd.id, amount: 1, currency: "TJS", purpose: "HACK", txDate: today });
await attack("transfer out of foreign account", "POST", "/cash", { type: "transfer", accountId: B.cashTjs.id, counterAccountId: C.bankTjs.id, amount: 100, currency: "TJS", purpose: "HACK", txDate: today });
await attack("own cash order -> foreign refs", "PATCH", `/cash/${C.cashOrder}`, { projectId: B.project, categoryId: B.incomeCat.id, counterpartyId: B.counterparty });
await attack("lead with foreign project", "POST", "/leads", { clientName: "HACK", phone: "+992 90 000 00 02", source: "site", projectId: B.project, roomsLabel: "2", budget: 1, managerId: C.employeeId });
await attack("lead with foreign manager", "POST", "/leads", { clientName: "HACK", phone: "+992 90 000 00 03", source: "site", projectId: C.project, roomsLabel: "2", budget: 1, managerId: B.employeeId });
await attack("own lead -> foreign manager", "PATCH", `/leads/${C.lead}`, { managerId: B.employeeId, projectId: B.project });
await attack("contract on foreign unit", "POST", "/contracts", { unitId: B.units[1], clientId: C.client, managerId: C.employeeId, downPayment: 0, installmentCount: 1, firstDue: today });
await attack("contract for foreign client", "POST", "/contracts", { unitId: C.units[1], clientId: B.client, managerId: C.employeeId, downPayment: 0, installmentCount: 1, firstDue: today });
await attack("contract with foreign manager", "POST", "/contracts", { unitId: C.units[1], clientId: C.client, managerId: B.employeeId, downPayment: 0, installmentCount: 1, firstDue: today });
await attack("contract down payment into foreign account", "POST", "/contracts", { unitId: C.units[1], clientId: C.client, managerId: C.employeeId, downPayment: 10, installmentCount: 1, firstDue: today, accountId: B.cashUsd.id });
await attack("payment on foreign contract", "POST", "/payments", { contractId: B.contract, amount: 1, paidAt: today, paymentType: "installment", purpose: "HACK", accountId: C.cashUsd.id });
await attack("payment into foreign account", "POST", "/payments", { contractId: C.contract, amount: 1, paidAt: today, paymentType: "installment", purpose: "HACK", accountId: B.cashUsd.id });
await attack("units import into foreign block", "POST", "/units/import", { blockId: B.block, rows: [{ entrance: 1, floor: 2, unitNumber: "99", category: "apartment", rooms: 1, areaSqm: 1, pricePerSqm: 1, currency: "USD" }] });
await attack("unit add into foreign block", "POST", "/units", { blockId: B.block });
await attack("task with foreign assignee", "POST", "/tasks", { title: "HACK", category: "reminder", bucket: "today", assigneeId: B.employeeId });
await attack("task with foreign project", "POST", "/tasks", { title: "HACK", category: "reminder", bucket: "today", projectId: B.project });
await attack("own task -> foreign assignee", "POST", `/tasks/${C.task}/assignee`, { assigneeId: B.employeeId });
await attack("stock in foreign project", "POST", "/warehouse/stocks", { projectId: B.project, material: "X", unit: "т", quantity: 1, avgPriceUsd: 1, avgPriceTjs: 1 });
await attack("requisition from foreign project", "POST", "/warehouse/requisitions", { type: "writeoff", fromProjectId: B.project, toLabel: "x", material: "Цемент", unit: "т", quantity: 1 });
await attack("asset with foreign MOL", "POST", "/assets", { name: "X", inventoryNo: `H-${stamp}`, molId: B.employeeId, location: "x", projectId: null, bookValueTjs: 1, depreciationTjs: 0 });
await attack("asset in foreign project", "POST", "/assets", { name: "X", inventoryNo: `H2-${stamp}`, molId: C.employeeId, location: "x", projectId: B.project, bookValueTjs: 1, depreciationTjs: 0 });
await attack("work in foreign block", "POST", "/construction", { blockId: B.block, stageName: "HACK", plannedStart: today, plannedEnd: today });
await attack("work with foreign responsible", "POST", "/construction", { blockId: C.block, stageName: "HACK", plannedStart: today, plannedEnd: today, responsibleId: B.employeeId });
await attack("work after foreign work", "POST", "/construction", { blockId: C.block, stageName: "HACK", plannedStart: today, plannedEnd: today, afterId: B.work });
await attack("own block -> foreign foreman", "POST", `/projects/blocks/${C.block}/foreman`, { employeeId: B.employeeId });
await attack("invoice in foreign project", "POST", "/invoices", { projectId: B.project, counterpartyId: C.counterparty, supplierDoc: "H", settlement: "debt", currency: "TJS", date: today, material: "X", unit: "т", quantity: 1, price: 1 });
await attack("invoice with foreign counterparty", "POST", "/invoices", { projectId: C.project, counterpartyId: B.counterparty, supplierDoc: "H", settlement: "debt", currency: "TJS", date: today, material: "X", unit: "т", quantity: 1, price: 1 });
await attack("paid invoice from foreign account", "POST", "/invoices", { projectId: C.project, counterpartyId: C.counterparty, supplierDoc: "H", settlement: "paid", currency: "TJS", date: today, material: "X", unit: "т", quantity: 1, price: 1, accountId: B.cashTjs.id });
await attack("housing request for foreign unit", "POST", "/housing/requests", { unitId: B.units[0], text: "HACK", phone: "+992 90 000 00 04" });

// 3. Search must not show B's rows to C.
const search = await c.call("GET", `/search?q=${encodeURIComponent("Клиент B")}`);
const searchText = JSON.stringify(search.json);
if (searchText.includes(B.client) || searchText.includes(B.lead)) findings.push({ name: "search leaks foreign rows", status: search.status, body: searchText.slice(0, 200) });

// 4. B's data must be byte-identical after the attack; C's own data is compared to spot rows that now point at B.
const after = await snapshot(b.call);
for (const path of Object.keys(before)) {
  if (before[path] !== after[path]) findings.push({ name: `victim data changed: ${path}`, status: 0, body: "" });
}
const afterC = JSON.stringify(await snapshot(c.call));
const bIds = [B.project, B.block, B.client, B.lead, B.counterparty, B.employeeId, B.employee2, B.payrollRow, B.charge, B.cashTjs.id, B.bankTjs.id, B.cashUsd.id, B.incomeCat.id, B.contract, B.work, ...B.units];
for (const id of bIds) if (afterC.includes(id)) findings.push({ name: `attacker's data now references victim id ${id}`, status: 0, body: "" });

console.log(log.join("\n"));
console.log(`\nrequests: ${log.length}, findings: ${findings.length}`);
for (const f of findings) console.log("FINDING", JSON.stringify(f));
console.log(JSON.stringify({ tenantB: b.tenantId, tenantC: c.tenantId, emails: [b.email, c.email] }));
void beforeC;
// A leak fails the run, so `pnpm test` and CI stop on it.
process.exitCode = findings.length ? 1 : 0;
