// Utilities through the real API on a throwaway company (name QA-SEC-HOUSE-*): which month and tariff may be accrued,
// payments that may not exceed the debt, a tariff edit and a payment at once, two liquidations of one charge at once,
// the journal, residents' requests, and the owners the housing role sees without reading contracts.
// The API must run with MAIL_MODE=console and not in production (the registration code comes back in the answer).
// Usage: node housing-test.mjs [api]      — `pnpm test` runs it on a scratch database.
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
// The server dates documents by its own clock; this script runs on the same machine.
const today = new Date().toLocaleDateString("en-CA");
const month = (delta) => {
  const [year, value] = today.slice(0, 7).split("-").map(Number);
  const date = new Date(Date.UTC(year, value - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
};
const MONTHS = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const label = (period) => `${MONTHS[Number(period.slice(5, 7)) - 1]} ${period.slice(0, 4)}`;
const plain = (text) => String(text ?? "").replace(/ /g, " ");

function session() {
  let cookie = "";
  return async function call(method, path, body) {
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
  };
}
const call = session();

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
const money = (value) => Math.round(Number(value) * 100) / 100;
const sorted = (values) => [...values].sort((a, b) => a - b);
const idOf = (json) => json?.id ?? json?.project?.id ?? json?.block?.id ?? json?.client?.id ?? json?.contract?.id;

// --- A company with a delivered block: three flats and a parking place, one flat sold.
const email = `qa-sec-house-${stamp}@example.test`;
const start = must(await call("POST", "/auth/register/start", { name: "QA Housing", company: `QA-SEC-HOUSE-${stamp}`, email, phone: qaPhone() }), "register");
if (!start.devCode) throw new Error("API не вернул код регистрации: нужен SMS_MODE=console и не production");
must(await call("POST", "/auth/register/verify", { email, code: start.devCode }), "verify");
const me = must(await call("GET", "/auth/me"), "me");
const project = idOf(must(await call("POST", "/projects", { name: "ЖК Сданный", address: "ул. Сданная, 1" }), "project"));
const blockRes = must(await call("POST", `/projects/${project}/blocks`, { name: "А", floors: 2, entrances: 1 }), "block");
const block = idOf(blockRes) ?? blockRes.block?.id;
must(
  await call("POST", "/units/import", {
    blockId: block,
    rows: [
      { entrance: 1, floor: 1, unitNumber: "1", category: "apartment", rooms: 2, areaSqm: 50, pricePerSqm: 1000, currency: "USD" },
      { entrance: 1, floor: 1, unitNumber: "2", category: "apartment", rooms: 3, areaSqm: 72.5, pricePerSqm: 1000, currency: "USD" },
      { entrance: 1, floor: 2, unitNumber: "3", category: "apartment", rooms: 1, areaSqm: 40, pricePerSqm: 1000, currency: "USD" },
      { entrance: 1, floor: 0, unitNumber: "П1", category: "parking", rooms: 0, areaSqm: 15, pricePerSqm: 500, currency: "USD" },
    ],
  }),
  "units",
);
const unitsRes = must(await call("GET", "/units"), "units list");
const units = (Array.isArray(unitsRes) ? unitsRes : unitsRes.units ?? []).filter((unit) => unit.blockId === block);
const unit = (number) => units.find((row) => row.unitNumber === number).id;
const owner = idOf(must(await call("POST", "/clients", { fullName: "Собственник Один", phone: "+992 90 123 45 67" }), "client"));
must(await call("POST", "/contracts", { unitId: unit("1"), clientId: owner, managerId: me.employee.id, downPayment: 0, installmentCount: 1, firstDue: today }), "contract");

const books = must(await call("GET", "/cash"), "cash");
const till = books.accounts.find((row) => row.name === "Касса TJS");
const cash = async () => must(await call("GET", "/cash"), "cash");
const balance = async (id) => money((await cash()).accounts.find((row) => row.id === id).balance);
const housing = async () => must(await call("GET", "/housing"), "housing");
const chargeOf = async (number, period) => (await housing()).charges.find((row) => row.unitId === unit(number) && row.period === period);
const pay = (id, amount) => call("POST", `/housing/charges/${id}/pay`, { amount, accountId: till.id });
const audit = async () => must(await call("GET", "/audit-log"), "audit");

const NOW = month(0);
const BEFORE = month(-1);

// --- 1. Accrual: only for a delivered block, a real month that has begun, a tariff the database can keep.
expect("до сдачи блока начислять не за что", (await call("POST", "/housing/accrue", { period: NOW, tariff: 3.4 })).status, 400);
must(await call("POST", `/projects/blocks/${block}/commission`, {}), "commission");
expect("месяц 13 отклонён", (await call("POST", "/housing/accrue", { period: `${NOW.slice(0, 4)}-13`, tariff: 3.4 })).status, 400);
// Two months ahead: on the last day of a month the server already accepts the next one (a day of margin for time zones).
const ahead = await call("POST", "/housing/accrue", { period: month(2), tariff: 3.4 });
expect("месяц, который не начался, отклонён", [ahead.status, /ещё не начался/.test(String(ahead.json.message))], [400, true]);
const fine = await call("POST", "/housing/accrue", { period: NOW, tariff: 3.375 });
expect("тариф с тремя знаками отклонён (база хранит два)", [fine.status, /двух знаков/.test(String(fine.json.message))], [400, true]);
const accrued = must(await call("POST", "/housing/accrue", { period: NOW, tariff: 3.4 }), "accrue");
expect("начислено трём квартирам, паркинг пропущен", [accrued.created, money(accrued.total)], [3, 552.5]);
expect("суммы по площади", [money((await chargeOf("1", NOW)).charged), money((await chargeOf("2", NOW)).charged), money((await chargeOf("3", NOW)).charged)], [170, 246.5, 136]);
const again = await call("POST", "/housing/accrue", { period: NOW, tariff: 3.4 });
expect("повторное начисление отклонено", [again.status, /уже начислена/.test(String(again.json.message))], [400, true]);
const accrueNote = (await audit()).find((row) => row.action === "accrue_housing" && row.entityId === NOW);
expect("в журнале начисление по-русски", plain(accrueNote?.reason), `${label(NOW)}: 3 помещения по 3,40 с. за м², начислено 552,50 с.`);
const twice = await Promise.all([1, 2].map(() => call("POST", "/housing/accrue", { period: BEFORE, tariff: 3 })));
expect("два начисления месяца сразу: одно прошло, второе отказ без ошибки сервера", sorted(twice.map((res) => res.status)), [200, 400]);
expect("за прошлый месяц три начисления", (await housing()).charges.filter((row) => row.period === BEFORE).length, 3);

// --- 2. Payment: not more than the debt, into the till, an order that names the flat and the month.
const c1 = await chargeOf("1", NOW);
const over = await pay(c1.id, 170.01);
expect("оплата больше долга отклонена, а не урезана", [over.status, plain(over.json.message)], [400, "Сумма больше долга: осталось 170,00 с."]);
expect("отказ деньги не тронул", [money((await chargeOf("1", NOW)).paid), await balance(till.id)], [0, 0]);
expect("оплата 100", (await pay(c1.id, 100)).status, 200);
const order = (await cash()).transactions.find((row) => row.paymentId === `housing:${c1.id}`);
expect("ордер называет квартиру и месяц", plain(order?.purpose), `Квартплата: ЖК Сданный · А, кв. 1 за ${label(NOW)}`);
expect("касса +100, долг 70", [await balance(till.id), money((await chargeOf("1", NOW)).paid)], [100, 100]);
const payNote = (await audit()).find((row) => row.action === "pay_housing" && row.entityId === c1.id);
expect("в журнале оплата: квартира, месяц, сумма, счёт, номер", plain(payNote?.reason), `ЖК Сданный · А, кв. 1 · ${label(NOW)}: 100,00 с. в «Касса TJS», ${order?.number}`);

// --- 3. Two payments of one charge at once: both fit, or the second is refused; never past the sum.
const c2 = await chargeOf("2", NOW);
expect("две оплаты по 100 при долге 246,50 — обе прошли", (await Promise.all([pay(c2.id, 100), pay(c2.id, 100)])).map((res) => res.status), [200, 200]);
const last = await Promise.all([pay(c2.id, 40), pay(c2.id, 40)]);
expect("две оплаты по 40 при долге 46,50 — прошла одна", sorted(last.map((res) => res.status)), [200, 400]);
expect("оплачено 240 из 246,50", money((await chargeOf("2", NOW)).paid), 240);

// --- 4. A tariff edit and a payment of one charge at once: the charge is never paid past its sum.
const c3 = await chargeOf("3", NOW);
const [edited, paid] = await Promise.all([call("PATCH", `/housing/charges/${c3.id}`, { tariff: 2 }), pay(c3.id, 136)]);
const c3after = await chargeOf("3", NOW);
expect("правка тарифа и оплата сразу: прошло одно", [edited.status, paid.status].filter((status) => status === 200).length, 1);
expect("оплачено не больше начисленного", money(c3after.paid) <= money(c3after.charged), true);

// --- 5. Two orders of one charge liquidated at once: both reductions count.
const twoOrders = (await cash()).transactions.filter((row) => row.paymentId === `housing:${c2.id}` && money(row.amount) === 100);
const tillBefore = await balance(till.id);
const storno = await Promise.all(twoOrders.map((row) => call("POST", `/cash/${row.id}/liquidate`, { reason: "двойная оплата" })));
expect("две ликвидации сразу", storno.map((res) => res.status), [200, 200]);
expect("с начисления сняты обе оплаты: 240 − 200 = 40", money((await chargeOf("2", NOW)).paid), 40);
expect("из кассы ушло 200", money(tillBefore - (await balance(till.id))), 200);

// --- 6. Corrections of a charge.
const b3 = await chargeOf("3", BEFORE);
expect("тариф неоплаченного начисления изменён", (await call("PATCH", `/housing/charges/${b3.id}`, { tariff: 3.6 })).status, 200);
const tariffNote = (await audit()).find((row) => row.action === "update_housing_charge" && row.entityId === b3.id);
expect("в журнале тариф и сумма было → стало", plain(tariffNote?.reason), `ЖК Сданный · А, кв. 3 · ${label(BEFORE)}: тариф 3,00 → 3,60 с. за м², начислено 120,00 → 144,00 с.`);
expect("тариф с тремя знаками при правке отклонён", (await call("PATCH", `/housing/charges/${b3.id}`, { tariff: 3.605 })).status, 400);
expect("оплаченное начисление не изменить и не удалить", [(await call("PATCH", `/housing/charges/${c1.id}`, { tariff: 1 })).status, (await call("DELETE", `/housing/charges/${c1.id}`)).status], [409, 409]);
expect("неоплаченное начисление удаляется", (await call("DELETE", `/housing/charges/${b3.id}`)).status, 200);
const removed = (await audit()).find((row) => row.action === "delete_housing_charge" && row.entityId === b3.id);
expect("в журнале удаление: квартира, месяц, сумма", plain(removed?.reason), `ЖК Сданный · А, кв. 3 · ${label(BEFORE)}, начислено было 144,00 с.`);

// --- 7. Residents' requests.
expect("заявка с коротким телефоном отклонена", (await call("POST", "/housing/requests", { unitId: unit("1"), text: "Течёт кран", phone: "12-34" })).status, 400);
const request = must(await call("POST", "/housing/requests", { unitId: unit("1"), text: "Течёт кран на кухне", phone: "+992 90 123 45 67" }), "request");
expect("автор заявки — собственник по договору", request.author, "Собственник Один");
expect("заявка закрыта", (await call("POST", `/housing/requests/${request.id}/close`, {})).json.status, "done");
expect("повторное закрытие без ошибки", (await call("POST", `/housing/requests/${request.id}/close`, {})).status, 200);
const notes = await audit();
expect("в журнале новая заявка и одно закрытие", [notes.filter((row) => row.action === "create_housing_request" && row.entityId === request.id).length, notes.filter((row) => row.action === "close_housing_request" && row.entityId === request.id).length], [1, 1]);
expect("правка с неверным телефоном отклонена", (await call("PATCH", `/housing/requests/${request.id}`, { phone: "1" })).status, 400);
expect("правка текста", (await call("PATCH", `/housing/requests/${request.id}`, { text: "Течёт кран в ванной" })).status, 200);
const changed = (await audit()).find((row) => row.action === "update_housing_request" && row.entityId === request.id);
expect("в журнале что изменено", plain(changed?.reason), "ЖК Сданный · А, кв. 1: изменены текст");

// --- 8. The housing role reads no contracts but sees the owners.
const managerEmail = `qa-sec-house-mgr-${stamp}@example.test`;
const managerPhone = qaPhone();
must(await call("POST", "/users", { fullName: "Управляющий Дома", email: managerEmail, phone: managerPhone, role: "housing", position: "Управляющий" }), "housing user");
const manager = session();
must(await smsLogin(manager, managerPhone), "manager login");
expect("управляющий не читает договоры", (await manager("GET", "/contracts")).status, 403);
const seen = must(await manager("GET", "/housing"), "manager housing");
expect("но видит собственника квартиры", seen.owners?.find((row) => row.unitId === unit("1"))?.name, "Собственник Один");
expect("у непроданной квартиры собственника нет", seen.owners?.some((row) => row.unitId === unit("3")), false);

// --- 9. The till agrees with the posted orders.
const posted = (await cash()).transactions.filter((row) => row.paymentId?.startsWith("housing:") && row.status === "posted");
expect("касса = проведённые оплаты квартплаты", await balance(till.id), money(posted.reduce((sum, row) => sum + Number(row.amount), 0)));
const charges = (await housing()).charges;
expect("ни одно начисление не оплачено сверх суммы", charges.every((row) => money(row.paid) <= money(row.charged)), true);

console.log(results.join("\n"));
console.log(`\n${results.length - failed} ok, ${failed} failed.`);
process.exitCode = failed ? 1 : 0;
