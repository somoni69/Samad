// Money through the real API on a throwaway company (name QA-SEC-MONEY-*): the installment schedule, client payments,
// the cash journal behind them, storno, and plain cash orders. Every figure is checked against arithmetic done here,
// not against what the API said a moment ago.
// The API must run with MAIL_MODE=console and not in production (the registration code comes back in the answer).
// Usage: node money-test.mjs [api]      — `pnpm test` runs it on a scratch database.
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
const cents = (value) => Math.round(Number(value) * 100);
const money = (value) => cents(value) / 100;
const total = (values) => values.reduce((sum, value) => sum + cents(value), 0) / 100;

// --- A company with one block of three apartments: 50 m² at 1000 USD, so each costs 50 000 USD.
const email = `qa-sec-money-${stamp}@example.test`;
const start = must(await call("POST", "/auth/register/start", { name: "QA Money", company: `QA-SEC-MONEY-${stamp}`, email, phone: qaPhone() }), "register");
if (!start.devCode) throw new Error("API не вернул код регистрации: нужен SMS_MODE=console и не production");
must(await call("POST", "/auth/register/verify", { email, code: start.devCode }), "verify");
const me = must(await call("GET", "/auth/me"), "me");

const cash = async () => must(await call("GET", "/cash"), "cash");
const balanceOf = async (id) => money((await cash()).accounts.find((account) => account.id === id).balance);
const book = await cash();
const cashUsd = book.accounts.find((account) => account.type === "cash" && account.currency === "USD");
const cashTjs = book.accounts.find((account) => account.type === "cash" && account.currency === "TJS");
const bankTjs = book.accounts.find((account) => account.type === "bank" && account.currency === "TJS");
const incomeCat = book.categories.find((category) => category.kind === "income");
const expenseCat = book.categories.find((category) => category.kind === "expense");
expect("новая компания: касса пуста", [money(cashUsd.balance), money(cashTjs.balance), money(bankTjs.balance), book.transactions.length], [0, 0, 0, 0]);

const project = must(await call("POST", "/projects", { name: "ЖК Деньги", address: "ул. Тестовая, 1" }), "project");
const projectId = project.id ?? project.project?.id;
const blockRes = must(await call("POST", `/projects/${projectId}/blocks`, { name: "А", floors: 2, entrances: 1 }), "block");
const blockId = blockRes.id ?? blockRes.block?.id;
must(await call("POST", "/units/import", { blockId, rows: [1, 2, 3].map((n) => ({ entrance: 1, floor: 1, unitNumber: `${n}`, category: "apartment", rooms: 2, areaSqm: 50, pricePerSqm: 1000, currency: "USD" })) }), "units");
const unitsNow = async () => {
  const list = must(await call("GET", "/units"), "units");
  return (Array.isArray(list) ? list : list.units).filter((unit) => unit.blockId === blockId).sort((a, b) => a.unitNumber.localeCompare(b.unitNumber));
};
const units = await unitsNow();
const clientRes = must(await call("POST", "/clients", { fullName: "Покупатель Тестовый", phone: "+992 90 111 22 33" }), "client");
const clientId = clientRes.id ?? clientRes.client?.id;
const contractOf = async (id) => must(await call("GET", `/contracts/${id}`), "contract");
const statusOf = async (unitId) => (await unitsNow()).find((unit) => unit.id === unitId).status;

// --- 1. Contract in installments: 50 000 total, 5 000 down, the remaining 45 000 in 7 payments.
const firstDue = "2027-01-31";
const made = await call("POST", "/contracts", { unitId: units[0].id, clientId, managerId: me.employee.id, downPayment: 5000, installmentCount: 7, firstDue });
expect("договор создан", made.status, 201);
const contractId = made.json.id;
let contract = await contractOf(contractId);
expect("сумма договора = площадь × цена", money(contract.totalAmount), 50000);
expect("график: 7 платежей", contract.schedule.length, 7);
expect("график: сумма равна долгу после взноса", total(contract.schedule.map((row) => row.plannedAmount)), 45000);
expect("график: шесть равных и остаток в последнем", contract.schedule.map((row) => money(row.plannedAmount)), [6428.57, 6428.57, 6428.57, 6428.57, 6428.57, 6428.57, 6428.58]);
expect("график: даты помесячно, без перескока через февраль", contract.schedule.slice(0, 4).map((row) => row.dueDate), ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
expect("график: взнос в него не разносится", total(contract.schedule.map((row) => row.paidAmount)), 0);
expect("взнос проведён платёжом", contract.payments.map((row) => [row.paymentType, money(row.amount), row.status]), [["down", 5000, "posted"]]);
expect("взнос пришёл в кассу USD", await balanceOf(cashUsd.id), 5000);
expect("помещение в рассрочке", await statusOf(units[0].id), "installment");
expect("то же помещение второй раз не продать", (await call("POST", "/contracts", { unitId: units[0].id, clientId, managerId: me.employee.id, downPayment: 0, installmentCount: 2, firstDue })).status, 409);
expect("взнос больше цены отклонён", (await call("POST", "/contracts", { unitId: units[1].id, clientId, managerId: me.employee.id, downPayment: 50000.01, installmentCount: 1, firstDue })).status, 400);
expect("рассрочка без платежей отклонена", (await call("POST", "/contracts", { unitId: units[1].id, clientId, managerId: me.employee.id, downPayment: 100, installmentCount: 0, firstDue })).status, 400);
expect("отклонённые попытки помещение не заняли", await statusOf(units[1].id), "available");

// --- 2. A payment of 10 000: closes the first installment and part of the second, and lands in the cash journal.
const pay = (amount, extra = {}) => call("POST", "/payments", { contractId, amount, paidAt: today, paymentType: "installment", purpose: "Платёж по графику", ...extra });
const first = await pay(10000);
expect("платёж принят", first.status, 201);
contract = await contractOf(contractId);
expect("платёж разнесён по графику по порядку", contract.schedule.map((row) => money(row.paidAmount)), [6428.57, 3571.43, 0, 0, 0, 0, 0]);
expect("касса USD выросла на платёж", await balanceOf(cashUsd.id), 15000);
let journal = (await cash()).transactions;
const order = journal.find((row) => row.paymentId === first.json.id);
expect("у платежа есть приходный ордер", [order?.type, money(order?.amount ?? 0), order?.currency, order?.status, order?.accountId], ["income", 10000, "USD", "posted", cashUsd.id]);
expect("остаток после ордера записан", money(order?.balanceAfter ?? 0), 15000);
expect("номера ордеров не повторяются", new Set(journal.map((row) => row.number)).size, journal.length);
expect("второй первый взнос отклонён", (await pay(100, { paymentType: "down" })).status, 400);
expect("нулевой платёж отклонён", (await pay(0)).status, 400);
expect("платёж больше остатка долга отклонён", (await pay(35000.01)).status, 400);
expect("отклонённые платежи кассу не тронули", await balanceOf(cashUsd.id), 15000);
expect("платёж на счёт в другой валюте отклонён", (await pay(100, { accountId: cashTjs.id })).status, 400);

// --- 3. Storno of the payment: the money leaves the cash desk, the schedule opens again, nothing is deleted.
expect("ликвидация без причины отклонена", (await call("POST", `/payments/${first.json.id}/liquidate`, { reason: "  " })).status, 400);
expect("платёж ликвидирован", (await call("POST", `/payments/${first.json.id}/liquidate`, { reason: "ошибка кассира" })).status, 200);
contract = await contractOf(contractId);
expect("график снова не оплачен", total(contract.schedule.map((row) => row.paidAmount)), 0);
expect("касса USD вернулась к взносу", await balanceOf(cashUsd.id), 5000);
expect("платёж остался в истории как ликвидированный", contract.payments.find((row) => row.id === first.json.id)?.status, "liquidated");
journal = (await cash()).transactions;
expect("его ордер остался в журнале как ликвидированный", journal.find((row) => row.paymentId === first.json.id)?.status, "liquidated");
expect("повторная ликвидация деньги второй раз не двигает", [(await call("POST", `/payments/${first.json.id}/liquidate`, { reason: "ещё раз" })).status >= 400, await balanceOf(cashUsd.id)], [true, 5000]);

// --- 4. Paying the whole debt completes the contract and sells the unit; storno brings both back.
const rest = await pay(45000);
expect("остаток долга принят одним платежом", rest.status, 201);
contract = await contractOf(contractId);
expect("график закрыт полностью", contract.schedule.map((row) => money(row.paidAmount)), contract.schedule.map((row) => money(row.plannedAmount)));
expect("договор исполнен, помещение продано", [contract.status, await statusOf(units[0].id)], ["completed", "sold"]);
expect("сверх цены договора платёж не принимается", (await pay(0.01)).status, 400);
expect("исполненный договор не расторгается", (await call("POST", `/contracts/${contractId}/terminate`, { reason: "передумал" })).status, 409);
expect("ликвидация платежа", (await call("POST", `/payments/${rest.json.id}/liquidate`, { reason: "возврат" })).status, 200);
contract = await contractOf(contractId);
expect("договор снова действует, помещение снова в рассрочке", [contract.status, await statusOf(units[0].id)], ["active", "installment"]);
expect("касса USD: остался только взнос", await balanceOf(cashUsd.id), 5000);

// --- 5. Termination frees the unit, keeps the money history, and stops new payments.
expect("расторжение без причины отклонено", (await call("POST", `/contracts/${contractId}/terminate`, { reason: "" })).status, 400);
expect("договор расторгнут", (await call("POST", `/contracts/${contractId}/terminate`, { reason: "отказ покупателя" })).status, 200);
expect("помещение вернулось в продажу", await statusOf(units[0].id), "available");
expect("платёж по расторгнутому договору отклонён", (await pay(100)).status, 409);
expect("взнос остался в кассе как история", await balanceOf(cashUsd.id), 5000);
const again = await call("POST", "/contracts", { unitId: units[0].id, clientId, managerId: me.employee.id, downPayment: 50000, installmentCount: 0, firstDue });
expect("помещение продаётся заново, сразу за полную цену", [again.status, (await contractOf(again.json.id)).status, (await contractOf(again.json.id)).schedule.length, await statusOf(units[0].id)], [201, "completed", 0, "sold"]);
expect("номера договоров разные", again.json.number !== contract.number, true);
expect("касса USD: взнос и полная оплата", await balanceOf(cashUsd.id), 55000);

// --- 6. Plain cash orders in somoni: income, expense, the overdraft guard, transfer, storno.
const post = (body) => call("POST", "/cash", { currency: "TJS", txDate: today, purpose: "тест", ...body });
const income = await post({ type: "income", accountId: cashTjs.id, categoryId: incomeCat.id, amount: 1000.5 });
expect("приход принят", income.status, 201);
expect("касса TJS после прихода", await balanceOf(cashTjs.id), 1000.5);
const expense = await post({ type: "expense", accountId: cashTjs.id, categoryId: expenseCat.id, amount: 300.25 });
expect("расход принят", expense.status, 201);
expect("касса TJS после расхода", await balanceOf(cashTjs.id), 700.25);
expect("расход больше остатка отклонён", (await post({ type: "expense", accountId: cashTjs.id, categoryId: expenseCat.id, amount: 700.26 })).status, 400);
expect("расход по статье прихода отклонён", (await post({ type: "expense", accountId: cashTjs.id, categoryId: incomeCat.id, amount: 1 })).status, 400);
expect("операция в чужой валюте счёта отклонена", (await post({ type: "income", accountId: cashTjs.id, categoryId: incomeCat.id, amount: 1, currency: "USD" })).status, 400);
expect("отклонённые ордера остаток не тронули", await balanceOf(cashTjs.id), 700.25);
const transfer = await post({ type: "transfer", accountId: cashTjs.id, counterAccountId: bankTjs.id, amount: 200 });
expect("перевод принят", transfer.status, 201);
expect("перевод: с кассы ушло, в банк пришло", [await balanceOf(cashTjs.id), await balanceOf(bankTjs.id)], [500.25, 200]);
expect("перевод на тот же счёт отклонён", (await post({ type: "transfer", accountId: cashTjs.id, counterAccountId: cashTjs.id, amount: 1 })).status, 400);
expect("перевод между валютами отклонён", (await post({ type: "transfer", accountId: cashTjs.id, counterAccountId: cashUsd.id, amount: 1 })).status, 400);
const idOf = (json) => json.id ?? json.order?.id ?? json.transaction?.id;
expect("сторно перевода", (await call("POST", `/cash/${idOf(transfer.json)}/liquidate`, { reason: "не тот счёт" })).status, 200);
expect("сторно перевода вернуло оба счёта", [await balanceOf(cashTjs.id), await balanceOf(bankTjs.id)], [700.25, 0]);
expect("сторно расхода", (await call("POST", `/cash/${idOf(expense.json)}/liquidate`, { reason: "ошибка" })).status, 200);
expect("сторно расхода вернуло деньги", await balanceOf(cashTjs.id), 1000.5);
expect("сторно того же ордера дважды отклонено", (await call("POST", `/cash/${idOf(expense.json)}/liquidate`, { reason: "ещё раз" })).status >= 400, true);
expect("остаток после двойного сторно не изменился", await balanceOf(cashTjs.id), 1000.5);

// --- 7. The books agree with themselves: each balance equals the sum of its posted orders, nothing was deleted.
const finalBook = await cash();
for (const account of [cashUsd, cashTjs, bankTjs]) {
  let sum = 0;
  for (const row of finalBook.transactions) {
    if (row.status !== "posted") continue;
    if (row.accountId === account.id) sum += row.type === "income" ? cents(row.amount) : -cents(row.amount);
    if (row.counterAccountId === account.id && row.type === "transfer") sum += cents(row.amount);
  }
  expect(`остаток счёта «${account.name}» = сумме проведённых ордеров`, money(finalBook.accounts.find((row) => row.id === account.id).balance), sum / 100);
}
expect("в журнале все ордера на месте: 4 от договоров и 3 кассовых", finalBook.transactions.length, 7);
expect("ликвидированных в журнале четыре", finalBook.transactions.filter((row) => row.status === "liquidated").length, 4);
const payments = must(await call("GET", "/payments"), "payments");
expect("платежи клиентов: проведены два взноса, ликвидированы два платежа", [payments.filter((row) => row.status === "posted").length, payments.filter((row) => row.status === "liquidated").length], [2, 2]);

// --- 8. The bell counter is counted in the database: it must agree with the list it summarises.
const notifications = must(await call("GET", "/notifications"), "notifications");
const unread = notifications.filter((row) => !row.read);
expect("деньги породили уведомления", notifications.length > 0, true);
expect("счётчик колокольчика = непрочитанным в списке", must(await call("GET", "/notifications/unread-count"), "count"), { unread: unread.length, critical: unread.filter((row) => row.critical).length });
must(await call("POST", `/notifications/${unread[0].id}/read`, {}), "read one");
expect("после прочтения одного счётчик меньше на один", must(await call("GET", "/notifications/unread-count"), "count").unread, unread.length - 1);
must(await call("POST", "/notifications/read-all", {}), "read all");
expect("после «прочитать все» счётчик ноль", must(await call("GET", "/notifications/unread-count"), "count"), { unread: 0, critical: 0 });

// --- 9. Storno cannot overdraw an account, bad wording and dates are refused, a payment can be re-worded, forms print.
const incomeBack = await post({ type: "income", accountId: cashTjs.id, categoryId: incomeCat.id, amount: 500 });
const spentAgain = await post({ type: "expense", accountId: cashTjs.id, categoryId: expenseCat.id, amount: 1400 });
expect("деньги прихода потрачены, на счёте остаток меньше прихода", await balanceOf(cashTjs.id), 100.5);
const blocked = await call("POST", `/cash/${idOf(incomeBack.json)}/liquidate`, { reason: "ошибка" });
expect("приход, деньги которого потрачены, не ликвидируется", blocked.status, 409);
expect("отказ ликвидации назвал причину", /уже потрачены/.test(JSON.stringify(blocked.json)), true);
expect("отказ ликвидации оставил остаток и ордер как были", [await balanceOf(cashTjs.id), (await cash()).transactions.find((row) => row.id === idOf(incomeBack.json)).status], [100.5, "posted"]);
expect("после сторно расхода приход ликвидируется", [(await call("POST", `/cash/${idOf(spentAgain.json)}/liquidate`, { reason: "вернули" })).status, (await call("POST", `/cash/${idOf(incomeBack.json)}/liquidate`, { reason: "ошибка" })).status, await balanceOf(cashTjs.id)], [200, 200, 1000.5]);
const toBank = await post({ type: "transfer", accountId: cashTjs.id, counterAccountId: bankTjs.id, amount: 300 });
const bankSpent = await post({ type: "expense", accountId: bankTjs.id, categoryId: expenseCat.id, amount: 250 });
expect("перевод, пришедший на счёт, который уже потратили, не ликвидируется", [(await call("POST", `/cash/${idOf(toBank.json)}/liquidate`, { reason: "не туда" })).status, await balanceOf(bankTjs.id), await balanceOf(cashTjs.id)], [409, 50, 700.5]);
must(await call("POST", `/cash/${idOf(bankSpent.json)}/liquidate`, { reason: "вернули" }), "bank storno");
expect("после возврата трат перевод ликвидируется", [(await call("POST", `/cash/${idOf(toBank.json)}/liquidate`, { reason: "не туда" })).status, await balanceOf(bankTjs.id), await balanceOf(cashTjs.id)], [200, 0, 1000.5]);
expect("ордер без назначения отклонён", (await post({ type: "income", accountId: cashTjs.id, amount: 1, purpose: "   " })).status, 400);
expect("ордер из будущего отклонён", (await post({ type: "income", accountId: cashTjs.id, amount: 1, txDate: "2099-01-01" })).status, 400);
expect("отклонённые ордера остаток не тронули", await balanceOf(cashTjs.id), 1000.5);

const second = await call("POST", "/contracts", { unitId: units[1].id, clientId, managerId: me.employee.id, downPayment: 1000, installmentCount: 2, firstDue });
const secondId = second.json.id;
const payTwo = await call("POST", "/payments", { contractId: secondId, amount: 500, paidAt: today, paymentType: "installment", purpose: "Первый взнос по графику" });
expect("платёж по второму договору принят", payTwo.status, 201);
expect("платёж из будущего отклонён", (await call("POST", "/payments", { contractId: secondId, amount: 10, paidAt: "2099-01-01", paymentType: "installment", purpose: "x" })).status, 400);
expect("платёж без назначения отклонён", (await call("POST", "/payments", { contractId: secondId, amount: 10, paidAt: today, paymentType: "installment", purpose: "   " })).status, 400);
const edited = await call("PATCH", `/payments/${payTwo.json.id}`, { purpose: "  Исправленное назначение  " });
expect("назначение платежа исправлено", [edited.status, edited.json.purpose, money(edited.json.amount)], [200, "Исправленное назначение", 500]);
expect("пустое назначение платежа отклонено", (await call("PATCH", `/payments/${payTwo.json.id}`, { purpose: " " })).status, 400);
const secondNow = await contractOf(secondId);
expect("правка не тронула сумму и график", [money(secondNow.payments.find((row) => row.id === payTwo.json.id).amount), total(secondNow.schedule.map((row) => row.paidAmount))], [500, 500]);
expect("чужой платёж править нельзя", (await call("PATCH", "/payments/pay-not-mine", { purpose: "x" })).status, 404);

const raw = async (path) => {
  const res = await fetch(API + path, { headers: { origin: ORIGIN, cookie } });
  const bytes = Buffer.from(await res.arrayBuffer());
  return { status: res.status, type: res.headers.get("content-type"), pdf: bytes.subarray(0, 4).toString() === "%PDF" };
};
const supplier = must(await call("POST", "/counterparties", { name: "Поставщик Тест", inn: "123456789", contact: "", phone: "", specialty: "" }), "supplier");
const invoice = must(await call("POST", "/invoices", { projectId, counterpartyId: supplier.id, supplierDoc: "  НД-77  ", settlement: "debt", currency: "TJS", date: today, lines: [{ material: "Цемент", unit: "меш.", quantity: 10, price: 55.5 }, { material: "Песок", unit: "т", quantity: 2, price: 120 }] }), "invoice");
expect("номер документа поставщика сохраняется без пробелов", invoice.supplierDoc, "НД-77");
expect("накладная из будущего отклонена", (await call("POST", "/invoices", { projectId, counterpartyId: supplier.id, supplierDoc: "НД-78", settlement: "debt", currency: "TJS", date: "2099-01-01", lines: [{ material: "Цемент", unit: "меш.", quantity: 1, price: 1 }] })).status, 400);
expect("квитанция клиенту выдаётся PDF", await raw(`/documents/payment/${payTwo.json.id}?format=pdf`), { status: 200, type: "application/pdf", pdf: true });
expect("квитанция клиенту выдаётся Word", (await raw(`/documents/payment/${payTwo.json.id}?format=docx`)).status, 200);
expect("накладная выдаётся PDF", await raw(`/documents/invoice/${invoice.id}?format=pdf`), { status: 200, type: "application/pdf", pdf: true });
expect("ордер на перевод печатается", (await raw(`/documents/cash/${idOf(toBank.json)}?format=pdf`)).pdf, true);
expect("чужая накладная не печатается", (await raw("/documents/invoice/inv-not-mine?format=pdf")).status, 404);
expect("ликвидация платежа по второму договору", (await call("POST", `/payments/${payTwo.json.id}/liquidate`, { reason: "тест" })).status, 200);
expect("ликвидированный платёж не правится", (await call("PATCH", `/payments/${payTwo.json.id}`, { purpose: "позже" })).status, 409);

// --- 10. Возврат покупателю: only after termination, never more than paid and not yet returned, through a cash order.
const refund = (body) => call("POST", `/contracts/${secondId}/refund`, { amount: 100, accountId: cashUsd.id, date: today, ...body });
expect("по действующему договору возврат не оформляется", (await refund({})).status, 409);
must(await call("POST", `/contracts/${secondId}/terminate`, { reason: "покупатель отказался" }), "terminate second");
const usdBefore = await balanceOf(cashUsd.id);
expect("возврат больше оплаченного отклонён", (await refund({ amount: 1000.01 })).status, 400);
expect("возврат со счёта в другой валюте отклонён", (await refund({ accountId: cashTjs.id })).status, 400);
expect("возврат из будущего отклонён", (await refund({ date: "2099-01-01" })).status, 400);
expect("отклонённые возвраты кассу не тронули", await balanceOf(cashUsd.id), usdBefore);
const firstRefund = await refund({ amount: 600, purpose: "  Возврат части взноса  " });
expect("возврат принят", firstRefund.status, 201);
expect("возврат — расходный ордер договора", [firstRefund.json.id.startsWith("cash-refund-"), firstRefund.json.type, firstRefund.json.contractId, money(firstRefund.json.amount), firstRefund.json.purpose], [true, "expense", secondId, 600, "Возврат части взноса"]);
const refundBook = await cash();
expect("возврат по статье «Возврат покупателям»", refundBook.categories.find((row) => row.id === firstRefund.json.categoryId)?.name, "Возврат покупателям");
expect("касса USD уменьшилась на возврат", await balanceOf(cashUsd.id), money(usdBefore - 600));
expect("вернуть больше остатка нельзя", (await refund({ amount: 400.01 })).status, 400);
expect("остаток возвращается вторым ордером", (await refund({ amount: 400 })).status, 201);
expect("когда всё возвращено, новый возврат отклонён", (await refund({ amount: 1 })).status, 409);
const downId = (await contractOf(secondId)).payments.find((row) => row.paymentType === "down").id;
expect("взнос, который уже вернули, не ликвидируется", (await call("POST", `/payments/${downId}/liquidate`, { reason: "ошибка" })).status, 409);
expect("и через его кассовый ордер тоже", (await call("POST", `/cash/cash-${downId}/liquidate`, { reason: "ошибка" })).status, 409);
expect("отказ ликвидации взноса кассу не тронул", await balanceOf(cashUsd.id), money(usdBefore - 1000));
expect("ордер возврата правится только как документ", (await call("PATCH", `/cash/${firstRefund.json.id}`, { purpose: "x" })).status, 400);
expect("форма возврата выдаётся PDF", await raw(`/documents/refund/${firstRefund.json.id}?format=pdf`), { status: 200, type: "application/pdf", pdf: true });
expect("обычный ордер формой возврата не печатается", (await raw(`/documents/refund/cash-${downId}?format=pdf`)).status, 404);
expect("ликвидация ордера возврата отменяет возврат", [(await call("POST", `/cash/${firstRefund.json.id}/liquidate`, { reason: "не выдали" })).status, await balanceOf(cashUsd.id)], [200, money(usdBefore - 400)]);
expect("после отмены возврата снова можно вернуть 600", (await refund({ amount: 600.01 })).status, 400);
expect("и ровно 600 проходят", (await refund({ amount: 600 })).status, 201);
expect("в аудите есть возвраты", must(await call("GET", "/audit-log"), "audit").filter((row) => row.action === "refund_contract").length, 3);

// --- 8. Переоформление: the buyer moves to another unit, everything paid is credited to a new contract, no money moves.
must(await call("POST", "/units/import", { blockId, rows: [
  { entrance: 1, floor: 2, unitNumber: "4", category: "apartment", rooms: 3, areaSqm: 60, pricePerSqm: 1000, currency: "USD" },
  { entrance: 1, floor: 2, unitNumber: "5", category: "storage", rooms: 0, areaSqm: 10, pricePerSqm: 1000, currency: "USD" },
  { entrance: 1, floor: 2, unitNumber: "6", category: "apartment", rooms: 2, areaSqm: 50, pricePerSqm: 11000, currency: "TJS" },
  { entrance: 1, floor: 2, unitNumber: "7", category: "apartment", rooms: 2, areaSqm: 50, pricePerSqm: 1000, currency: "USD" },
] }), "units for reissue");
const unitNo = async (no) => (await unitsNow()).find((unit) => unit.unitNumber === no);
const [bigger, cheap, inTjs, same] = [await unitNo("4"), await unitNo("5"), await unitNo("6"), await unitNo("7")];
const moving = must(await call("POST", "/contracts", { unitId: units[1].id, clientId, managerId: me.employee.id, downPayment: 5000, installmentCount: 5, firstDue }), "contract to reissue");
const monthly = must(await call("POST", "/payments", { contractId: moving.id, amount: 6000, paidAt: today, paymentType: "installment", purpose: "Рассрочка" }), "payment to carry");
const cashBefore = await balanceOf(cashUsd.id);
const reissue = (id, body) => call("POST", `/contracts/${id}/reissue`, { unitId: bigger.id, installmentCount: 4, firstDue, reason: "выбрал квартиру побольше", ...body });
expect("переоформление на помещение дешевле оплаченного отклонено", (await reissue(moving.id, { unitId: cheap.id })).status, 400);
expect("переоформление в другую валюту отклонено", (await reissue(moving.id, { unitId: inTjs.id })).status, 400);
expect("переоформление на то же помещение отклонено", (await reissue(moving.id, { unitId: units[1].id })).status, 400);
expect("переоформление на проданное помещение отклонено", (await reissue(moving.id, { unitId: units[0].id })).status, 409);
expect("переоформление без причины отклонено", (await reissue(moving.id, { reason: "  " })).status, 400);
expect("переоформление без платежей на остаток отклонено", (await reissue(moving.id, { installmentCount: 0 })).status, 400);
expect("отклонённые попытки ничего не заняли", [await statusOf(bigger.id), await statusOf(units[1].id), (await contractOf(moving.id)).status], ["available", "installment", "active"]);
const reissued = await reissue(moving.id, {});
expect("договор переоформлен", reissued.status, 201);
const successor = await contractOf(reissued.json.id);
const replaced = await contractOf(moving.id);
expect("старый договор закрыт со ссылкой на новый", [replaced.status, replaced.reissuedToId, replaced.payments.length], ["terminated", successor.id, 0]);
expect("старое помещение вернулось в продажу, новое в рассрочке", [await statusOf(units[1].id), await statusOf(bigger.id)], ["available", "installment"]);
expect("новый договор: цена нового помещения, взнос зачтён", [successor.status, money(successor.totalAmount), money(successor.downPayment), successor.reissuedFromId, successor.clientId, successor.unitId], ["active", 60000, 5000, moving.id, clientId, bigger.id]);
expect("новый договор под своим номером", successor.number !== replaced.number, true);
expect("все платежи перенесены в новый договор", successor.payments.map((row) => [row.id, money(row.amount), row.unitId]).sort(), [[`pay-${moving.id}-down`, 5000, bigger.id], [monthly.id, 6000, bigger.id]].sort());
expect("график: оплаченное — первой строкой, остаток на 4 платежа", successor.schedule.map((row) => [money(row.plannedAmount), money(row.paidAmount)]), [[6000, 6000], [12250, 0], [12250, 0], [12250, 0], [12250, 0]]);
expect("график: план равен цене без взноса", total(successor.schedule.map((row) => row.plannedAmount)), 55000);
expect("касса не изменилась", await balanceOf(cashUsd.id), cashBefore);
const carried = (await cash()).transactions.filter((row) => [`pay-${moving.id}-down`, monthly.id].includes(row.paymentId));
expect("ордера платежей теперь у нового договора", carried.map((row) => row.contractId), [successor.id, successor.id]);
expect("на старый договор платёж не принимается", (await call("POST", "/payments", { contractId: moving.id, amount: 100, paidAt: today, paymentType: "installment", purpose: "x" })).status, 409);
expect("второй раз старый договор не переоформить", (await reissue(moving.id, { unitId: same.id })).status, 409);
expect("по переоформленному договору возвращать нечего", (await call("POST", `/contracts/${moving.id}/refund`, { amount: 1, accountId: cashUsd.id, date: today })).status, 409);
const toPay = await call("POST", "/payments", { contractId: successor.id, amount: 12250, paidAt: today, paymentType: "installment", purpose: "Рассрочка" });
expect("новый договор принимает платежи по новому графику", [toPay.status, (await contractOf(successor.id)).schedule.map((row) => money(row.paidAmount))], [201, [6000, 12250, 0, 0, 0]]);
const fullyPaid = await reissue(again.json.id, { unitId: same.id, installmentCount: 0 });
const fullSuccessor = await contractOf(fullyPaid.json.id);
expect("оплаченный договор переоформляется на равное по цене помещение сразу закрытым", [fullyPaid.status, fullSuccessor.status, fullSuccessor.schedule.length, await statusOf(same.id), await statusOf(units[0].id)], [201, "completed", 0, "sold", "available"]);
expect("в аудите есть переоформления", must(await call("GET", "/audit-log"), "audit").filter((row) => row.action === "reissue_contract").length, 2);

console.log(results.join("\n"));
console.log(`\n${results.length - failed} ok, ${failed} failed.`);
process.exitCode = failed ? 1 : 0;
