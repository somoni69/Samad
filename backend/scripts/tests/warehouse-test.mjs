// Warehouse through the real API on a throwaway company (name QA-SEC-STOCK-*): arrivals by invoice and the moving
// average, one row per material however it is typed, units, write-offs and moves by request, liquidation of an
// arrival, and the races two sessions can run into. Figures are checked against arithmetic done here.
// The API must run with MAIL_MODE=console and not in production (the registration code comes back in the answer).
// Usage: node warehouse-test.mjs [api]      — `pnpm test` runs it on a scratch database.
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
const today = new Date().toISOString().slice(0, 10);

let cookie = "";
async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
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
function expect(label, actual, wanted) {
  const ok = JSON.stringify(actual) === JSON.stringify(wanted);
  if (!ok) failed += 1;
  results.push(`${ok ? "ok  " : "FAIL"} ${label}: ${JSON.stringify(actual)}${ok ? "" : ` (ждали ${JSON.stringify(wanted)})`}`);
}
const must = (res, what) => {
  if (res.status >= 300) throw new Error(`${what}: ${res.status} ${JSON.stringify(res.json).slice(0, 300)}`);
  return res.json;
};
const idOf = (row) => row.id ?? row.project?.id;
const qty = (value) => Math.round(Number(value) * 1000) / 1000;
const money = (value) => Math.round(Number(value) * 100) / 100;
const sorted = (values) => [...values].sort((a, b) => a - b);

// --- A company with two ЖК and a supplier.
const email = `qa-sec-stock-${stamp}@example.test`;
const start = must(await call("POST", "/auth/register/start", { name: "QA Stock", company: `QA-SEC-STOCK-${stamp}`, email, phone: qaPhone() }), "register");
if (!start.devCode) throw new Error("API не вернул код регистрации: нужен SMS_MODE=console и не production");
must(await call("POST", "/auth/register/verify", { email, code: start.devCode }), "verify");
const A = idOf(must(await call("POST", "/projects", { name: "ЖК Склад А", address: "ул. Складская, 1" }), "project A"));
const B = idOf(must(await call("POST", "/projects", { name: "ЖК Склад Б", address: "ул. Складская, 2" }), "project B"));
const supplier = idOf(must(await call("POST", "/counterparties", { name: "Поставщик Склад", inn: "123456789", contact: "", phone: "", specialty: "цемент" }), "supplier"));

const warehouse = async () => must(await call("GET", "/warehouse"), "warehouse");
const rowsOf = async (projectId, material) =>
  (await warehouse()).stocks.filter((row) => row.projectId === projectId && row.material.toLocaleLowerCase("ru") === material.toLocaleLowerCase("ru"));
const figures = async (projectId, material) => {
  const rows = await rowsOf(projectId, material);
  return rows.length === 1 ? [qty(rows[0].quantity), money(rows[0].avgPriceTjs)] : { rows: rows.length };
};
const invoice = (lines, extra = {}) =>
  call("POST", "/invoices", { projectId: A, counterpartyId: supplier, supplierDoc: `Н-${Math.random().toString(36).slice(2, 7)}`, settlement: "debt", currency: "TJS", date: today, lines, ...extra });
const request = (body) => call("POST", "/warehouse/requisitions", { type: "writeoff", fromProjectId: A, toLabel: "Блок А, кладка", unit: "мешок", ...body });
const issue = (id) => call("POST", `/warehouse/requisitions/${id}/issue`, {});
const requestOf = async (id) => (await warehouse()).requisitions.find((row) => row.id === id);

// --- 1. Arrival and the moving average.
const first = await invoice([{ material: "Цемент М400", unit: "мешок", quantity: 100, price: 50 }]);
expect("приход принят", first.status, 201);
expect("на складе 100 мешков по 50", await figures(A, "Цемент М400"), [100, 50]);

// --- 2. One row per material however it is typed; another unit is refused.
const second = await invoice([{ material: "  цемент   м400 ", unit: "Мешок", quantity: 50, price: 56 }]);
expect("другое написание идёт в ту же позицию", [second.status, second.json.lines?.[0]?.material, second.json.lines?.[0]?.unit], [201, "Цемент М400", "мешок"]);
expect("средняя цена (100×50 + 50×56) / 150 = 52", await figures(A, "Цемент М400"), [150, 52]);
const tons = await invoice([{ material: "Цемент М400", unit: "т", quantity: 2, price: 1000 }]);
expect("приход в тоннах к мешкам отклонён", [tons.status, /мешок/.test(String(tons.json.message))], [400, true]);
expect("отказ склад не тронул", await figures(A, "Цемент М400"), [150, 52]);
expect("одна накладная с материалом в двух единицах отклонена", (await invoice([{ material: "Песок", unit: "т", quantity: 2, price: 100 }, { material: "песок", unit: "кг", quantity: 5, price: 1 }])).status, 400);
expect("м3 и м³ — одна единица", (await invoice([{ material: "Бетон В25", unit: "м³", quantity: 4, price: 700 }, { material: "Бетон В25", unit: "м3", quantity: 1, price: 700 }])).status, 201);
expect("бетон одной позицией", await figures(A, "Бетон В25"), [5, 700]);

// --- 3. What a request must say.
expect("списание в другой единице отклонено", (await request({ material: "Цемент М400", unit: "т", quantity: 1 })).status, 400);
expect("списание материала, которого нет, отклонено", (await request({ material: "Гвозди", quantity: 1 })).status, 400);
expect("списание без «Куда» отклонено", (await request({ material: "Цемент М400", toLabel: "  ", quantity: 1 })).status, 400);
expect("перемещение не в ЖК отклонено", (await request({ type: "transfer", material: "Цемент М400", toLabel: "Блок Б, 3 этаж", quantity: 1 })).status, 400);
expect("перемещение в тот же ЖК отклонено", (await request({ type: "transfer", material: "Цемент М400", toLabel: "ЖК Склад А", quantity: 1 })).status, 400);
expect("закупка нового материала принимается", (await request({ type: "purchase", material: "Гвозди", unit: "кг", toLabel: "Кровля", quantity: 30 })).status, 201);

// --- 4. Write-off: valued at the average of the moment the material leaves.
const writeoff = must(await request({ material: "цемент м400", quantity: 30 }), "writeoff");
expect("заявка записана как ведёт склад", [writeoff.lines[0].material, writeoff.lines[0].unit], ["Цемент М400", "мешок"]);
expect("списание отпущено", (await issue(writeoff.id)).status, 200);
expect("на складе 120", await figures(A, "Цемент М400"), [120, 52]);
expect("сумма списания 30 × 52", money((await requestOf(writeoff.id)).amountTjs), 1560);
expect("отпущенную заявку второй раз не отпустить", (await issue(writeoff.id)).status, 409);
expect("отпущенную заявку не отменить", (await call("POST", `/warehouse/requisitions/${writeoff.id}/cancel`, {})).status, 409);
expect("отпущенную заявку не изменить", (await call("PATCH", `/warehouse/requisitions/${writeoff.id}`, { type: "writeoff", fromProjectId: A, toLabel: "x", material: "Цемент М400", unit: "мешок", quantity: 1 })).status, 409);
expect("отпущенную заявку не удалить", (await call("DELETE", `/warehouse/requisitions/${writeoff.id}`)).status, 409);

// --- 5. A move brings the material to the other ЖК at the same average.
const move = must(await request({ type: "transfer", material: "Цемент М400", toLabel: "жк склад б", quantity: 20 }), "move");
expect("ЖК назначения записан своим названием", move.toLabel, "ЖК Склад Б");
expect("перемещение отпущено", (await issue(move.id)).status, 200);
expect("на складе А 100, на складе Б 20 по 52", [await figures(A, "Цемент М400"), await figures(B, "Цемент М400")], [[100, 52], [20, 52]]);

// --- 6. Two requests on one material issued at once: the second sees what the first left.
const r1 = must(await request({ material: "Цемент М400", quantity: 60 }), "race 1");
const r2 = must(await request({ material: "Цемент М400", quantity: 60 }), "race 2");
const both = await Promise.all([issue(r1.id), issue(r2.id)]);
expect("из двух заявок по 60 при остатке 100 прошла одна", sorted(both.map((res) => res.status)), [200, 400]);
expect("на складе 40, а не минус 20 и не 40 дважды", await figures(A, "Цемент М400"), [40, 52]);
const loser = both[0].status === 200 ? r2 : r1;
must(await call("POST", `/warehouse/requisitions/${loser.id}/cancel`, {}), "cancel loser");

// --- 7. Issue and cancel of one request at once: one of them wins, and the stock agrees with the status.
const r3 = must(await request({ material: "Цемент М400", quantity: 5 }), "race 3");
const pair = await Promise.all([issue(r3.id), call("POST", `/warehouse/requisitions/${r3.id}/cancel`, {})]);
const issuedWon = pair[0].status === 200;
expect("отпуск и отмена одной заявки: прошло одно", sorted(pair.map((res) => res.status)), [200, 409]);
expect("статус и склад сходятся", [(await requestOf(r3.id)).status, (await figures(A, "Цемент М400"))[0]], issuedWon ? ["issued", 35] : ["cancelled", 40]);

// --- 8. Two first arrivals of a new material at once: one row.
const arrivals = await Promise.all([1, 2].map(() => invoice([{ material: "Арматура А500", unit: "т", quantity: 5, price: 7000 }])));
expect("два первых прихода приняты", arrivals.map((res) => res.status), [201, 201]);
expect("одна позиция на 10 т", await figures(A, "Арматура А500"), [10, 7000]);

// --- 9. Liquidation counts what the invoice brought per material.
const gravel = must(await invoice([{ material: "Щебень", unit: "т", quantity: 10, price: 100 }, { material: "Щебень", unit: "т", quantity: 10, price: 100 }]), "gravel");
must(await issue(must(await request({ material: "Щебень", unit: "т", quantity: 5 }), "gravel use").id), "gravel issue");
const refused = await call("POST", `/invoices/${gravel.id}/liquidate`, { reason: "ошибка" });
expect("приход 10 + 10 при остатке 15 не ликвидируется", [refused.status, /осталось 15/.test(String(refused.json.message))], [409, true]);
expect("отказ ничего не тронул", [await figures(A, "Щебень"), (await warehouse()).invoices.find((row) => row.id === gravel.id).status], [[15, 100], "posted"]);
const rebar = arrivals[0].json;
expect("приход, который весь на складе, ликвидируется", (await call("POST", `/invoices/${rebar.id}/liquidate`, { reason: "двойной ввод" })).status, 200);
expect("после ликвидации 5 т по прежней цене", await figures(A, "Арматура А500"), [5, 7000]);
expect("первый приход цемента (100) при остатке меньше не ликвидируется", (await call("POST", `/invoices/${first.json.id}/liquidate`, { reason: "ошибка" })).status, 409);

// --- 10. Manual corrections of a position.
const cement = (await rowsOf(A, "Цемент М400"))[0];
expect("вторая позиция того же материала в другом регистре отклонена", (await call("POST", "/warehouse/stocks", { projectId: A, material: "ЦЕМЕНТ М400", unit: "мешок", quantity: 1, avgPriceUsd: 0, avgPriceTjs: 0 })).status, 409);
const rename = await call("PATCH", `/warehouse/stocks/${cement.id}`, { material: "Цемент ПЦ-400" });
expect("переименование материала из накладных отклонено", [rename.status, /ПН-/.test(String(rename.json.message))], [409, true]);
const before = qty(cement.quantity);
expect("ручная правка остатка", (await call("PATCH", `/warehouse/stocks/${cement.id}`, { quantity: before - 2 })).status, 200);
const audit = must(await call("GET", "/audit-log"), "audit");
const correction = audit.find((row) => row.action === "update_stock" && row.entityId === cement.id);
expect("в журнале было → стало", correction?.reason, `Цемент М400: остаток ${String(before).replace(".", ",")} → ${String(before - 2).replace(".", ",")} мешок`);
expect("в журнале приходы и новые заявки", [audit.filter((row) => row.action === "post_invoice").length >= 6, audit.some((row) => row.action === "create_requisition")], [true, true]);

console.log(results.join("\n"));
console.log(`\n${results.length - failed} ok, ${failed} failed.`);
process.exitCode = failed ? 1 : 0;
