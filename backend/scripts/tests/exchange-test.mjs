// Currency exchange through the real API on a throwaway company (name QA-SEC-FX-*): the rates the office may enter, both
// directions of an exchange, the date's own rate, two exchanges from one account at once, liquidation that cannot take
// back spent money, the journal of actions, and the journal's remainders against the accounts.
// The API must run with MAIL_MODE=console and not in production (the registration code comes back in the answer).
// Usage: node exchange-test.mjs [api]      — `pnpm test` runs it on a scratch database.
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
const yesterday = (() => {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return date.toLocaleDateString("en-CA");
})();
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
const price = (quote) => Math.round((1 / Number(quote)) * 10000) / 10000;
const sorted = (values) => [...values].sort((a, b) => a - b);
const idOf = (json) => json?.id ?? json?.order?.id ?? json?.transaction?.id;

const email = `qa-sec-fx-${stamp}@example.test`;
const start = must(await call("POST", "/auth/register/start", { name: "QA FX", company: `QA-SEC-FX-${stamp}`, email, phone: qaPhone() }), "register");
if (!start.devCode) throw new Error("API не вернул код регистрации: нужен SMS_MODE=console и не production");
must(await call("POST", "/auth/register/verify", { email, code: start.devCode }), "verify");

const cash = async () => must(await call("GET", "/cash"), "cash");
const books = await cash();
const account = (name) => books.accounts.find((row) => row.name === name);
const bankTjs = account("Банк TJS");
const tillTjs = account("Касса TJS");
const bankUsd = account("Банк USD");
const incomeCat = books.categories.find((row) => row.kind === "income");
const balance = async (id) => money((await cash()).accounts.find((row) => row.id === id).balance);
const post = (body) => call("POST", "/cash", { txDate: today, purpose: "обмен валют", ...body });
const exchange = (from, to, amount, currency, extra = {}) => post({ type: "exchange", accountId: from.id, counterAccountId: to.id, amount, currency, ...extra });
const audit = async () => must(await call("GET", "/audit-log"), "audit");
const liveRate = async () => {
  const rates = (await cash()).rates ?? [];
  return [...rates].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom) || b.id.localeCompare(a.id))[0];
};

// --- 1. A new company does not sell dollars cheaper than it buys them.
const initial = await liveRate();
expect("начальный курс: продажа не дешевле покупки", price(initial.sellTjsToUsd) >= Number(initial.buyUsdToTjs), true);

// --- 2. What a rate may be. Rates are ordered by the second they were entered: wait for the next second, or the new
// rate would tie with the company's first one and the tie would be broken by id.
await new Promise((resolve) => setTimeout(resolve, 1100));
const losing = await call("POST", "/cash/rates", { buyUsdToTjs: 10.85, sellUsdToTjs: 10.8 });
expect("продажа дешевле покупки отклонена", [losing.status, /дешевле покупки/.test(plain(losing.json.message))], [400, true]);
const rate = must(await call("POST", "/cash/rates", { buyUsdToTjs: 10.85, sellUsdToTjs: 10.95 }), "rate");
const stored = await liveRate();
expect("продажа 10,95 хранится без потери знаков", [stored.id, Number(stored.sellTjsToUsd), price(stored.sellTjsToUsd)], [rate.id, 0.0913242, 10.95]);
const rateNoteRow = (await audit()).find((row) => row.action === "exchange_rate" && row.entityId === rate.id);
expect("в журнале курс сомони за доллар", plain(rateNoteRow?.reason), "покупка 10,8500 · продажа 10,9500 с. за 1 $");

// --- 3. Money on the accounts.
must(await post({ type: "income", accountId: bankTjs.id, categoryId: incomeCat.id, amount: 100000, currency: "TJS", purpose: "взнос" }), "income TJS");
must(await post({ type: "income", accountId: bankUsd.id, categoryId: incomeCat.id, amount: 2000, currency: "USD", purpose: "взнос" }), "income USD");

// --- 4. Somoni into dollars at the sell price, dollars into somoni at the buy price.
const toUsd = await exchange(bankTjs, bankUsd, 100000, "TJS");
expect("обмен 100 000 с. на доллары", [toUsd.status, Number(toUsd.json.exchangeRate), money(toUsd.json.amountUsd), money(toUsd.json.amountTjs)], [201, 10.95, 9132.42, 100000]);
expect("счета после обмена в доллары", [await balance(bankTjs.id), await balance(bankUsd.id)], [0, 11132.42]);
const toTjs = await exchange(bankUsd, tillTjs, 1000, "USD");
expect("обмен 1 000 $ на сомони по покупке", [toTjs.status, Number(toTjs.json.exchangeRate), money(toTjs.json.amountTjs)], [201, 10.85, 10850]);
expect("счета после обмена в сомони", [await balance(bankUsd.id), await balance(tillTjs.id)], [10132.42, 10850]);
const posted = (await audit()).find((row) => row.action === "post_cash" && row.entityId === idOf(toUsd.json));
expect("в журнале обмен: обе суммы, счета, курс", plain(posted?.reason), `${toUsd.json.number} · Обмен: 100 000,00 с. «Банк TJS» → 9 132,42 $ «Банк USD» по 10,9500 с. за 1 $ · обмен валют`);

// --- 5. An exchange dated yesterday is priced by yesterday's rate (none was entered: the default 10,85 both ways).
must(await post({ type: "income", accountId: bankTjs.id, categoryId: incomeCat.id, amount: 1085, currency: "TJS", purpose: "взнос" }), "income for yesterday");
const backdated = await exchange(bankTjs, bankUsd, 1085, "TJS", { txDate: yesterday });
expect("вчерашний обмен — по вчерашнему курсу", [backdated.status, Number(backdated.json.exchangeRate), money(backdated.json.amountUsd)], [201, 10.85, 100]);

// --- 6. Refusals.
const before = [await balance(tillTjs.id), await balance(bankUsd.id)];
expect("обмен больше остатка отклонён", (await exchange(tillTjs, bankUsd, 10850.01, "TJS")).status, 400);
expect("обмен в той же валюте отклонён", (await exchange(tillTjs, bankTjs, 1, "TJS")).status, 400);
expect("перевод между валютами отклонён", (await post({ type: "transfer", accountId: tillTjs.id, counterAccountId: bankUsd.id, amount: 1, currency: "TJS" })).status, 400);
expect("обмен из будущего отклонён", (await exchange(tillTjs, bankUsd, 1, "TJS", { txDate: "2099-01-01" })).status, 400);
expect("отказы счета не тронули", [await balance(tillTjs.id), await balance(bankUsd.id)], before);

// --- 7. Two exchanges from one account at once: money for one of them.
const usdBefore = await balance(bankUsd.id);
const race = await Promise.all([exchange(tillTjs, bankUsd, 6000, "TJS"), exchange(tillTjs, bankUsd, 6000, "TJS")]);
expect("из двух обменов по 6 000 при остатке 10 850 прошёл один", sorted(race.map((res) => res.status)), [201, 400]);
const won = race.find((res) => res.status === 201).json;
expect("касса 4 850, доллары пришли один раз", [await balance(tillTjs.id), money((await balance(bankUsd.id)) - usdBefore)], [4850, money(won.amountUsd)]);

// --- 8. Liquidation takes back what arrived, or refuses when it was spent.
const refused = await call("POST", `/cash/${idOf(toTjs.json)}/liquidate`, { reason: "ошибка" });
expect("сомони уже потрачены: обмен не ликвидируется", [refused.status, /потрачены/.test(plain(refused.json.message))], [409, true]);
expect("отказ ничего не тронул", [await balance(bankUsd.id), await balance(tillTjs.id), (await cash()).transactions.find((row) => row.id === idOf(toTjs.json))?.status], [money(usdBefore + Number(won.amountUsd)), 4850, "posted"]);
const usdNow = await balance(bankUsd.id);
expect("обмен в доллары ликвидирован", (await call("POST", `/cash/${idOf(toUsd.json)}/liquidate`, { reason: "не тот счёт" })).status, 200);
expect("сомони вернулись, доллары ушли", [await balance(bankTjs.id), await balance(bankUsd.id)], [100000, money(usdNow - 9132.42)]);

// --- 9. The journal's remainders agree with the accounts, both legs counted.
const journal = await cash();
const moved = (tx, accountId, currency) => {
  if (tx.status !== "posted") return 0;
  const amount = Number(tx.amount);
  if (tx.accountId === accountId) return tx.type === "income" ? amount : -amount;
  if (tx.counterAccountId === accountId) {
    if (tx.type === "transfer") return amount;
    if (tx.type === "exchange") return currency === "USD" ? Number(tx.amountUsd) : Number(tx.amountTjs);
  }
  return 0;
};
const agree = journal.accounts.every((row) => money(journal.transactions.reduce((sum, tx) => sum + moved(tx, row.id, row.currency), 0)) === money(row.balance));
expect("каждый остаток = сумма его ордеров, обе стороны обмена", agree, true);

// --- 10. Rates: only the one in effect is corrected, and a correction keeps the office's sell price.
const fixed = await call("PATCH", `/cash/rates/${rate.id}`, { buyUsdToTjs: 10.86 });
expect("исправление покупки не сбрасывает продажу в зеркало", [fixed.status, price(fixed.json.sellTjsToUsd)], [200, 10.95]);
const fixNote = (await audit()).find((row) => row.action === "update_rate" && row.entityId === rate.id);
expect("в журнале было → стало", plain(fixNote?.reason), "покупка 10,8500 · продажа 10,9500 с. за 1 $ → покупка 10,8600 · продажа 10,9500 с. за 1 $");
expect("исправление в убыток отклонено", (await call("PATCH", `/cash/rates/${rate.id}`, { sellUsdToTjs: 10.5 })).status, 400);
const archived = await call("PATCH", `/cash/rates/${initial.id}`, { buyUsdToTjs: 11 });
expect("архивный курс не меняют", [archived.status, /Архивный курс/.test(plain(archived.json.message))], [409, true]);
expect("действующий курс не удалить", (await call("DELETE", `/cash/rates/${rate.id}`)).status, 409);
expect("архивный курс удаляется", (await call("DELETE", `/cash/rates/${initial.id}`)).status, 200);
const removed = (await audit()).find((row) => row.action === "delete_rate" && row.entityId === initial.id);
expect("в журнале удаление с ценами", /покупка .* · продажа .* с\. за 1 \$/.test(plain(removed?.reason)), true);

console.log(results.join("\n"));
console.log(`\n${results.length - failed} ok, ${failed} failed.`);
process.exitCode = failed ? 1 : 0;
