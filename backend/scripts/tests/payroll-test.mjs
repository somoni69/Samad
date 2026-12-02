// Payroll through the real API on a throwaway company (name QA-SEC-PAYR-*): which month may be accrued, what a row may
// subtract, payouts from the bank account, a liquidated payout and its second payout, a payout of the whole month, and
// the races two sessions can run into. Money is checked against arithmetic done here.
// The API must run with MAIL_MODE=console and not in production (the registration code comes back in the answer).
// Usage: node payroll-test.mjs [api]      — `pnpm test` runs it on a scratch database.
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
const net = (row) => money(Number(row.baseSalary) + Number(row.bonus) - Number(row.advance) - Number(row.deduction));

// --- A company with money in the bank and four employees, one of them without a salary.
const email = `qa-sec-payr-${stamp}@example.test`;
const start = must(await call("POST", "/auth/register/start", { name: "QA Payroll", company: `QA-SEC-PAYR-${stamp}`, email, phone: qaPhone() }), "register");
if (!start.devCode) throw new Error("API не вернул код регистрации: нужен SMS_MODE=console и не production");
must(await call("POST", "/auth/register/verify", { email, code: start.devCode }), "verify");

const cash = async () => must(await call("GET", "/cash"), "cash");
const books = await cash();
const account = (name) => books.accounts.find((row) => row.name === name);
const bank = account("Банк TJS");
const till = account("Касса TJS");
const bankUsd = account("Банк USD");
const incomeCat = books.categories.find((row) => row.kind === "income");
const expenseCat = books.categories.find((row) => row.kind === "expense" && row.name === "Прочие расходы");
const balance = async (id) => money((await cash()).accounts.find((row) => row.id === id).balance);
const post = (body) => call("POST", "/cash", { currency: "TJS", txDate: today, purpose: "тест ведомости", ...body });
const START = 40000;
must(await post({ type: "income", accountId: bank.id, categoryId: incomeCat.id, amount: START }), "money in the bank");

const hire = async (fullName, salaryTjs) =>
  must(await call("POST", "/employees", { fullName, position: "Инженер", department: "Стройка", phone: "", salaryTjs }), fullName).id;
const E1 = await hire("Алиев Алишер", 5000);
const E2 = await hire("Бобоев Бахтиёр", 3000);
const E3 = await hire("Валиева Вера", 4000);
const E4 = await hire("Гафуров Гафур", 0);
const mine = (rows) => rows.filter((row) => [E1, E2, E3, E4].includes(row.employeeId));
const payroll = async () => mine(must(await call("GET", "/payroll"), "payroll"));
const rowOf = async (employeeId, period) => (await payroll()).find((row) => row.employeeId === employeeId && row.period === period);
const ordersOf = async (rowId) => (await cash()).transactions.filter((row) => row.paymentId === `payroll:${rowId}`);
const pay = (rowId, accountId = bank.id) => call("POST", `/payroll/${rowId}/pay`, { accountId });
const adjust = (rowId, body) => call("PATCH", `/payroll/${rowId}`, body);
const liquidate = (orderId, reason) => call("POST", `/cash/${orderId}/liquidate`, { reason });

const NOW = month(0);
const BEFORE = month(-1);
const EARLIER = month(-2);

// --- 1. Which month: a real one that has begun.
expect("месяц 13 отклонён", (await call("POST", "/payroll/accrue", { period: `${NOW.slice(0, 4)}-13` })).status, 400);
const ahead = await call("POST", "/payroll/accrue", { period: month(2) });
expect("месяц, который не начался, отклонён", [ahead.status, /ещё не начался/.test(String(ahead.json.message))], [400, true]);
expect("предпросмотр будущего месяца отклонён", (await call("GET", `/payroll/accrual?period=${month(2)}`)).status, 400);

// --- 2. The preview says who gets a row, and the accrual does exactly that, once, even when clicked twice.
const preview = must(await call("GET", `/payroll/accrual?period=${NOW}`), "preview");
expect("предпросмотр: кому начислят", [preview.fresh.map((row) => row.fullName), money(preview.total), preview.existing], [["Алиев Алишер", "Бобоев Бахтиёр", "Валиева Вера"], 12000, 0]);
expect("предпросмотр: без оклада назван", preview.withoutSalary.includes("Гафуров Гафур"), true);
const twice = await Promise.all([1, 2].map(() => call("POST", "/payroll/accrue", { period: NOW })));
expect("два начисления сразу: оба без ошибки сервера", twice.map((res) => res.status), [200, 200]);
expect("строки созданы один раз", [sorted(twice.map((res) => res.json.created)), (await payroll()).filter((row) => row.period === NOW).length], [[0, 3], 3]);
const again = must(await call("POST", "/payroll/accrue", { period: NOW }), "accrue again");
expect("повторное начисление ничего не добавляет", [again.created, again.skipped], [0, 3]);
const rows = await payroll();
expect("строка несёт имя сотрудника", rows.find((row) => row.employeeId === E1)?.employeeName, "Алиев Алишер");
const audit = async () => must(await call("GET", "/audit-log"), "audit");
const accrued = (await audit()).filter((row) => row.action === "accrue_payroll" && row.entityId === NOW);
expect("в журнале одно начисление со строками и суммой", [accrued.length, plain(accrued[0]?.reason)], [1, `${label(NOW)}: строк 3, оклады 12 000,00 с.`]);

// --- 3. What a row may subtract.
const r1 = await rowOf(E1, NOW);
const r2 = await rowOf(E2, NOW);
const r3 = await rowOf(E3, NOW);
expect("аванс и удержание больше начисленного отклонены", (await adjust(r2.id, { advance: 3000, deduction: 0.01 })).status, 400);
expect("аванс на весь оклад принят", (await adjust(r2.id, { advance: 3000 })).status, 200);
expect("премия принята", (await adjust(r1.id, { bonus: 500 })).status, 200);
const edit = (await audit()).find((row) => row.action === "adjust_payroll" && row.entityId === r1.id);
expect("в журнале было → стало и итог", plain(edit?.reason), `Алиев Алишер · ${label(NOW)}: премия 0,00 → 500,00; к выплате 5 500,00 с.`);
const edits = (await audit()).filter((row) => row.action === "adjust_payroll").length;
expect("правка без изменений журнал не засоряет", [(await adjust(r1.id, { bonus: 500 })).status, (await audit()).filter((row) => row.action === "adjust_payroll").length], [200, edits]);

// --- 4. Payout: from a TJS bank account only, and once.
expect("нулевую строку не выплатить", (await pay(r2.id)).status, 400);
expect("из кассы не выплачивается", (await pay(r1.id, till.id)).status, 400);
expect("со счёта в долларах не выплачивается", (await pay(r1.id, bankUsd.id)).status, 400);
const race = await Promise.all([pay(r1.id), pay(r1.id)]);
expect("две выплаты одной строки сразу: прошла одна", sorted(race.map((res) => res.status)), [200, 409]);
expect("со счёта ушло один раз", await balance(bank.id), START - 5500);
const firstOrders = await ordersOf(r1.id);
expect("один ордер, связанный со строкой", [firstOrders.length, money(firstOrders[0]?.amount), firstOrders[0]?.status], [1, 5500, "posted"]);
expect("назначение ордера", plain(firstOrders[0]?.purpose), `Зарплата Алиев Алишер за ${label(NOW)}`);
const paidNote = (await audit()).find((row) => row.action === "pay_payroll" && row.entityId === r1.id);
expect("в журнале выплата: кому, сколько, с какого счёта, номер", plain(paidNote?.reason), `Алиев Алишер · ${label(NOW)}: 5 500,00 с. со счёта «Банк TJS», ${firstOrders[0]?.number}`);
expect("выплаченную строку не изменить и не удалить", [(await adjust(r1.id, { bonus: 1 })).status, (await call("DELETE", `/payroll/${r1.id}`)).status], [409, 409]);

// --- 5. A liquidated payout stays in the journal; the second payout gets an order of its own.
const old = firstOrders[0];
expect("ордер выплаты ликвидирован", (await liquidate(old.id, "не тот счёт")).status, 200);
expect("строка снова не выплачена, деньги вернулись", [(await rowOf(E1, NOW)).paid, await balance(bank.id)], [false, START]);
expect("повторная выплата", (await pay(r1.id)).status, 200);
const both = await ordersOf(r1.id);
const kept = both.find((row) => row.id === old.id);
const fresh = both.find((row) => row.id !== old.id);
expect("старый ордер на месте: номер, статус, причина", [kept?.number, kept?.status, kept?.liquidationReason], [old.number, "liquidated", "не тот счёт"]);
expect("новый ордер — свой номер и сумма", [Boolean(fresh), fresh?.number !== old.number, money(fresh?.amount), fresh?.status], [true, true, 5500, "posted"]);
expect("со счёта снова 5 500", await balance(bank.id), START - 5500);
expect("второй ордер тоже ликвидируется и возвращает строку", [(await liquidate(fresh.id, "проверка")).status, (await rowOf(E1, NOW)).paid, await balance(bank.id)], [200, false, START]);
must(await pay(r1.id), "pay E1 back");

// --- 6. An edit and a payout of one row at once: the order pays what the row says.
for (const bonus of [700, 0, 250]) {
  const [edited, paid] = await Promise.all([adjust(r3.id, { bonus }), pay(r3.id)]);
  const row = await rowOf(E3, NOW);
  const posted = (await ordersOf(r3.id)).filter((order) => order.status === "posted");
  expect(`правка (премия ${bonus}) и выплата сразу: ордер равен строке`, [paid.status, posted.length, money(posted[0]?.amount) === net(row), edited.status === 200 || edited.status === 409], [200, 1, true, true]);
  must(await liquidate(posted[0].id, "гонка"), "reset race");
}
must(await adjust(r3.id, { bonus: 0 }), "reset bonus");

// --- 7. The whole month at once: everyone or no one.
must(await call("POST", "/payroll/accrue", { period: BEFORE }), "accrue before");
const b2 = await rowOf(E2, BEFORE);
must(await adjust(b2.id, { advance: 3000 }), "zero row");
const beforeBatch = await balance(bank.id);
must(await post({ type: "transfer", accountId: bank.id, counterAccountId: till.id, amount: beforeBatch - 8000 }), "drain bank");
const short = await call("POST", "/payroll/pay-period", { period: BEFORE, accountId: bank.id });
expect("денег на месяц не хватает: отказ с суммами", [short.status, /к выплате/.test(String(short.json.message))], [400, true]);
expect("отказ ничего не выплатил", [(await payroll()).filter((row) => row.period === BEFORE && row.paid).length, await balance(bank.id)], [0, 8000]);
expect("из кассы месяц не выплачивается", (await call("POST", "/payroll/pay-period", { period: BEFORE, accountId: till.id })).status, 400);
must(await post({ type: "transfer", accountId: till.id, counterAccountId: bank.id, amount: beforeBatch - 8000 }), "money back");
const batch = await call("POST", "/payroll/pay-period", { period: BEFORE, accountId: bank.id });
expect("месяц выплачен: две строки, нулевая пропущена", [batch.status, batch.json.paid, batch.json.skipped, money(batch.json.total)], [200, 2, 1, 9000]);
expect("со счёта ушла сумма месяца", await balance(bank.id), money(beforeBatch - 9000));
const monthRows = (await payroll()).filter((row) => row.period === BEFORE);
expect("выплачены все, кроме нулевой", monthRows.filter((row) => row.paid).map((row) => row.employeeId).sort(), [E1, E3].sort());
const numbers = batch.json.cash.map((row) => row.number);
expect("ордера по алфавиту: Алиев, затем Валиева", [batch.json.cash.map((row) => plain(row.purpose).split(" за ")[0]), numbers[0] < numbers[1]], [["Зарплата Алиев Алишер", "Зарплата Валиева Вера"], true]);
const nothing = await call("POST", "/payroll/pay-period", { period: BEFORE, accountId: bank.id });
expect("второй раз выплачивать нечего", [nothing.status, /нулевой/.test(String(nothing.json.message))], [400, true]);
expect("пустой месяц", (await call("POST", "/payroll/pay-period", { period: month(-6), accountId: bank.id })).status, 400);

// --- 8. A month and one of its rows paid at once: each row once, the bank down by what was paid.
must(await call("POST", "/payroll/accrue", { period: EARLIER }), "accrue earlier");
const e1 = await rowOf(E1, EARLIER);
const atStart = await balance(bank.id);
const [monthRun, single] = await Promise.all([call("POST", "/payroll/pay-period", { period: EARLIER, accountId: bank.id }), pay(e1.id)]);
expect("месяц и строка сразу: месяц прошёл, строка — либо сама, либо в месяце", [monthRun.status, [200, 409].includes(single.status)], [200, true]);
const earlier = (await payroll()).filter((row) => row.period === EARLIER);
const postedEarlier = (await cash()).transactions.filter((row) => row.status === "posted" && earlier.some((item) => row.paymentId === `payroll:${item.id}`));
expect("каждая строка выплачена один раз", [earlier.every((row) => row.paid), postedEarlier.length], [true, 3]);
expect("со счёта ушло ровно 12 000", money(atStart - (await balance(bank.id))), 12000);

// --- 9. Removing rows, and the journal.
expect("выплаченную строку не удалить", (await call("DELETE", `/payroll/${e1.id}`)).status, 409);
expect("невыплаченную строку удалить можно", (await call("DELETE", `/payroll/${b2.id}`)).status, 200);
const removed = (await audit()).find((row) => row.action === "delete_payroll" && row.entityId === b2.id);
expect("в журнале удаление: кто, месяц, сумма", plain(removed?.reason), `Бобоев Бахтиёр · ${label(BEFORE)}, к выплате было 0,00 с.`);
const journal = await cash();
const salary = journal.transactions.filter((row) => row.paymentId?.startsWith("payroll:") && row.status === "posted");
expect("остаток банка = приход − выплаты", await balance(bank.id), money(START - salary.reduce((sum, row) => sum + Number(row.amount), 0)));
expect("выплачено всего 26 500", money(salary.reduce((sum, row) => sum + Number(row.amount), 0)), 26500);

console.log(results.join("\n"));
console.log(`\n${results.length - failed} ok, ${failed} failed.`);
process.exitCode = failed ? 1 : 0;
