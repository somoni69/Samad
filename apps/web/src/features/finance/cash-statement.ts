import { accountById, add2, formatDate, formatMoney, sub2, sum2, type CashTransaction, type DemoState } from "@wedom/shared";
import { escapeHtml } from "@/features/print/open-print";
import { CASH_TYPE_LABEL } from "./labels";
import { accountLabel } from "./lookup";

export interface CashStatementRow {
  id: string;
  date: string;
  number: string;
  label: string;
  inflow: number;
  outflow: number;
  balance: number;
}

/**
 * Оборот одного счёта. The account balance is the current one, so the closing figure is
 * rebuilt by rolling back orders after the period and the opening by rolling back the period itself.
 */
export function cashStatement(state: DemoState, accountId: string, from: string, to: string) {
  const account = accountById(state, accountId);
  const currency = account?.currency ?? "TJS";
  const day = (tx: CashTransaction) => tx.txDate.slice(0, 10);
  const effect = (tx: CashTransaction): number => {
    if (tx.accountId === accountId) return tx.type === "income" ? tx.amount : -tx.amount;
    if (tx.counterAccountId !== accountId) return 0;
    if (tx.type === "transfer") return tx.amount;
    if (tx.type === "exchange") return currency === "USD" ? tx.amountUsd : tx.amountTjs;
    return 0;
  };
  const posted = state.cashTx.filter((tx) => tx.status === "posted");
  const closing = sub2(account?.balance ?? 0, sum2(posted.filter((tx) => (to ? day(tx) > to : false)).map(effect)));
  const period = posted
    .filter((tx) => (!from || day(tx) >= from) && (!to || day(tx) <= to))
    .filter((tx) => effect(tx) !== 0)
    .sort((a, b) => day(a).localeCompare(day(b)) || a.number.localeCompare(b.number));
  const inflow = sum2(period.map((tx) => Math.max(0, effect(tx))));
  const outflow = sum2(period.map((tx) => Math.max(0, -effect(tx))));
  const opening = add2(closing, sub2(outflow, inflow));
  let running = opening;
  const rows: CashStatementRow[] = period.map((tx) => {
    const value = effect(tx);
    running = add2(running, value);
    const incoming = tx.counterAccountId === accountId;
    const label = incoming
      ? `${tx.type === "exchange" ? "Обмен с" : "Перевод с"} «${accountLabel(state, tx.accountId) || "счёт"}»`
      : tx.purpose || CASH_TYPE_LABEL[tx.type];
    return {
      id: tx.id,
      date: day(tx),
      number: tx.number,
      label,
      inflow: value > 0 ? value : 0,
      outflow: value < 0 ? -value : 0,
      balance: running,
    };
  });
  return { account, currency, opening, closing, inflow, outflow, rows };
}

export function cashStatementHtml(state: DemoState, model: ReturnType<typeof cashStatement>, from: string, to: string): string {
  const money = (value: number) => escapeHtml(formatMoney(value, model.currency));
  const body = model.rows
    .map(
      (row) =>
        `<tr><td class="num">${escapeHtml(formatDate(row.date))}</td><td class="num">${escapeHtml(row.number)}</td><td>${escapeHtml(row.label)}</td><td class="num right">${row.inflow ? money(row.inflow) : ""}</td><td class="num right">${row.outflow ? money(row.outflow) : ""}</td><td class="num right">${money(row.balance)}</td></tr>`,
    )
    .join("");
  const period = from || to ? `${from ? formatDate(from) : "начало"} — ${to ? formatDate(to) : "сегодня"}` : "за всё время";
  return `<h1>Оборот кассы</h1>
<p>${escapeHtml(state.tenant.name)} · ${escapeHtml(model.account?.name ?? "—")} · ${escapeHtml(period)}</p>
<table><tbody>
<tr><th>Остаток на начало</th><td class="num right">${money(model.opening)}</td></tr>
</tbody></table>
<table>
<thead><tr><th>Дата</th><th>Номер</th><th>Операция</th><th class="right">Приход</th><th class="right">Расход</th><th class="right">Остаток</th></tr></thead>
<tbody>${body || '<tr><td colspan="6">Движений нет</td></tr>'}</tbody>
<tfoot><tr><td colspan="3"><b>Обороты</b></td><td class="num right"><b>${money(model.inflow)}</b></td><td class="num right"><b>${money(model.outflow)}</b></td><td></td></tr></tfoot>
</table>
<p>Остаток на конец: <b>${money(model.closing)}</b></p>
<p style="margin-top:18px">Кассир ____________________&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Бухгалтер ____________________</p>`;
}
