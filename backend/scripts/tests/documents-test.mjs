// Printed forms through the real API on a throwaway company (name QA-SEC-DOCS-*): every kind renders to PDF and DOCX,
// and what the paper says is checked through ?format=json — a receipt repeats the figures of its own date, a cash
// order names who paid or received the money, a cancelled request and a terminated contract say so.
// The API must run with MAIL_MODE=console and not in production (the registration code comes back in the answer).
// Usage: node documents-test.mjs [api]      — `pnpm test` runs it on a scratch database.
const API = process.argv[2] ?? "http://localhost:4100/api";
const ORIGIN = process.env.TEST_ORIGIN ?? "http://localhost:3100";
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
const localDay = (shift) => {
  const date = new Date();
  date.setDate(date.getDate() + shift);
  return date.toLocaleDateString("en-CA");
};
const today = localDay(0);
const yesterday = localDay(-1);
const ru = (iso) => iso.split("-").reverse().join(".");
const plain = (text) => String(text ?? "").replace(/ /g, " ");

let cookie = "";
async function request(method, path, body) {
  return fetch(API + path, {
    method,
    headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
async function call(method, path, body) {
  const res = await request(method, path, body);
  for (const line of res.headers.getSetCookie?.() ?? []) {
    const pair = line.split(";")[0];
    if (pair.includes("session=") && !pair.endsWith("=")) cookie = pair;
  }
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text.slice(0, 200);
  }
  return { status: res.status, json };
}

const results = [];
let failed = 0;
function expect(what, actual, wanted) {
  const ok = JSON.stringify(actual) === JSON.stringify(wanted);
  if (!ok) failed += 1;
  results.push(`${ok ? "ok  " : "FAIL"} ${what}: ${JSON.stringify(actual)}${ok ? "" : ` (ждали ${JSON.stringify(wanted)})`}`);
}
const must = (res, what) => {
  if (res.status >= 300) throw new Error(`${what}: ${res.status} ${JSON.stringify(res.json).slice(0, 300)}`);
  return res.json;
};
const idOf = (json) => json?.id ?? json?.project?.id ?? json?.block?.id ?? json?.client?.id;
const doc = async (kind, id) => must(await call("GET", `/documents/${kind}/${encodeURIComponent(id)}?format=json`), `${kind} json`);
const row = (paper, label) => plain(paper.rows?.find(([name]) => name === label)?.[1]);
async function file(kind, id, format) {
  const res = await request("GET", `/documents/${kind}/${encodeURIComponent(id)}?format=${format}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  return [res.status, res.headers.get("content-type"), bytes.subarray(0, 4).toString("latin1"), bytes.length > 1000];
}

// --- A company with a sold flat, money, a salary, a warehouse request and a delivered block.
const email = `qa-sec-docs-${stamp}@example.test`;
const start = must(await call("POST", "/auth/register/start", { name: "QA Docs", company: `QA-SEC-DOCS-${stamp}`, email, phone: qaPhone() }), "register");
if (!start.devCode) throw new Error("API не вернул код регистрации: нужен SMS_MODE=console и не production");
must(await call("POST", "/auth/register/verify", { email, code: start.devCode }), "verify");
const me = must(await call("GET", "/auth/me"), "me");
const books = must(await call("GET", "/cash"), "cash");
const account = (name) => books.accounts.find((item) => item.name === name);
const cashUsd = account("Касса USD");
const bankTjs = account("Банк TJS");
const incomeCat = books.categories.find((item) => item.kind === "income");

const project = idOf(must(await call("POST", "/projects", { name: "ЖК Бумага", address: "ул. Печатная, 1" }), "project"));
const blockRes = must(await call("POST", `/projects/${project}/blocks`, { name: "А", floors: 2, entrances: 1 }), "block");
const block = idOf(blockRes) ?? blockRes.block?.id;
must(await call("POST", "/units/import", { blockId: block, rows: [1, 2].map((n) => ({ entrance: 1, floor: 1, unitNumber: `${n}`, category: "apartment", rooms: 2, areaSqm: 50, pricePerSqm: 1000, currency: "USD" })) }), "units");
const unitsRes = must(await call("GET", "/units"), "units");
const units = (Array.isArray(unitsRes) ? unitsRes : unitsRes.units).filter((unit) => unit.blockId === block).sort((a, b) => a.unitNumber.localeCompare(b.unitNumber));
const client = idOf(must(await call("POST", "/clients", { fullName: "Печатный Покупатель", phone: "+992 90 555 44 33" }), "client"));
const contract = must(await call("POST", "/contracts", { unitId: units[0].id, clientId: client, managerId: me.employee.id, downPayment: 5000, installmentCount: 3, firstDue: "2027-01-31" }), "contract");
const early = must(await call("POST", "/payments", { contractId: contract.id, amount: 1000, paidAt: yesterday, paymentType: "installment", purpose: "Взнос вчера", accountId: cashUsd.id }), "payment yesterday");
must(await call("POST", "/payments", { contractId: contract.id, amount: 2000, paidAt: today, paymentType: "installment", purpose: "Взнос сегодня", accountId: cashUsd.id }), "payment today");
const journal = must(await call("GET", "/cash"), "cash");
const earlyOrder = journal.transactions.find((tx) => tx.paymentId === early.id);

// --- 1. A buyer's receipt repeats the figures of its own date.
const receipt = await doc("payment", early.id);
expect("квитанция вчерашнего платежа: оплачено на её дату", row(receipt, `Оплачено по договору на ${ru(yesterday)}`), "1 000,00 $");
expect("и остаток на её дату", row(receipt, `Остаток по договору на ${ru(yesterday)}`), "49 000,00 $");
expect("ПКО платежа называет плательщика", row(await doc("cash", earlyOrder.id), "Принято от"), "Печатный Покупатель");

// --- 2. The contract says what is left and in which state it is.
const paper = await doc("contract", contract.id);
expect("договор: оплачено, остаток, статус", [row(paper, "Выплачено"), row(paper, "Остаток"), row(paper, "Статус")], ["8 000,00 $", "42 000,00 $", "Действует"]);

// --- 3. Salary: the slip names the order, the order names the employee.
const employee = idOf(must(await call("POST", "/employees", { fullName: "Бумажный Сотрудник", position: "Инженер", department: "Стройка", phone: "", salaryTjs: 3000 }), "employee"));
must(await call("POST", "/cash", { type: "income", accountId: bankTjs.id, categoryId: incomeCat.id, amount: 5000, currency: "TJS", purpose: "на зарплату", txDate: today }), "money");
must(await call("POST", "/payroll/accrue", { period: today.slice(0, 7) }), "accrue");
const payrollRow = must(await call("GET", "/payroll"), "payroll").find((item) => item.employeeId === employee);
const payout = must(await call("POST", `/payroll/${payrollRow.id}/pay`, { accountId: bankTjs.id }), "pay salary").cash;
expect("листок называет ордер выплаты", row(await doc("payroll", payrollRow.id), "Статус"), `Выплачено: ${payout.number} от ${ru(today)}`);
expect("РКО зарплаты называет получателя", row(await doc("cash", payout.id), "Выдано"), "Бумажный Сотрудник");

// --- 4. A cancelled warehouse request says it is cancelled.
must(await call("POST", "/warehouse/stocks", { projectId: project, material: "Цемент", unit: "мешок", quantity: 10, avgPriceUsd: 5, avgPriceTjs: 54 }), "stock");
const requisition = must(await call("POST", "/warehouse/requisitions", { type: "writeoff", fromProjectId: project, toLabel: "Блок А", material: "Цемент", unit: "мешок", quantity: 2 }), "requisition");
must(await call("POST", `/warehouse/requisitions/${requisition.id}/cancel`, {}), "cancel");
const reqPaper = await doc("requisition", requisition.id);
expect("заявка: заголовок и статус «Отменена»", [reqPaper.heading, reqPaper.lines.includes("Статус: Отменена")], [`Заявка на склад ${requisition.number}`, true]);

// --- 5. A utilities receipt: the organization and the tariff per m².
must(await call("POST", `/projects/blocks/${block}/commission`, {}), "commission");
must(await call("POST", "/housing/accrue", { period: today.slice(0, 7), tariff: 3.4 }), "housing accrue");
const charge = must(await call("GET", "/housing"), "housing").charges.find((item) => item.unitId === units[0].id);
const housePaper = await doc("receipt", charge.id);
expect("квитанция ЖКХ: организация, собственник, тариф за м²", [row(housePaper, "Организация"), row(housePaper, "Собственник"), row(housePaper, "Тариф")], [`QA-SEC-DOCS-${stamp}`, "Печатный Покупатель", "3,40 с. за м²"]);
const housePay = must(await call("POST", `/housing/charges/${charge.id}/pay`, { amount: 100, accountId: account("Касса TJS").id }), "housing pay");
const houseOrder = must(await call("GET", "/cash"), "cash").transactions.find((tx) => tx.paymentId === `housing:${housePay.id}`);
expect("ПКО квартплаты называет собственника и квартиру", row(await doc("cash", houseOrder.id), "Принято от"), "Печатный Покупатель, кв. 1");

// --- 6. A terminated contract and its refund.
must(await call("POST", `/contracts/${contract.id}/terminate`, { reason: "отказ покупателя" }), "terminate");
expect("расторгнутый договор так и печатается", row(await doc("contract", contract.id), "Статус"), "Расторгнут");
const refund = must(await call("POST", `/contracts/${contract.id}/refund`, { amount: 500, accountId: cashUsd.id, date: today, purpose: "Возврат" }), "refund");
expect("РКО возврата называет получателя", row(await doc("cash", refund.id), "Выдано"), "Печатный Покупатель");

// --- 7. Every form renders to PDF and DOCX; an unknown format is refused.
const kinds = [
  ["contract", contract.id],
  ["payment", early.id],
  ["cash", earlyOrder.id],
  ["payroll", payrollRow.id],
  ["requisition", requisition.id],
  ["receipt", charge.id],
  ["refund", refund.id],
];
for (const [kind, id] of kinds) {
  expect(`${kind}: PDF`, await file(kind, id, "pdf"), [200, "application/pdf", "%PDF", true]);
  expect(`${kind}: DOCX`, await file(kind, id, "docx"), [200, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "PK\u0003\u0004", true]);
}
expect("неизвестный формат отклонён", (await call("GET", `/documents/contract/${contract.id}?format=xml`)).status, 400);

console.log(results.join("\n"));
console.log(`\n${results.length - failed} ok, ${failed} failed.`);
process.exitCode = failed ? 1 : 0;
