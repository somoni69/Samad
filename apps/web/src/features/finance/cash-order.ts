import { amountInWords, formatDate, formatMoney, type CashTransaction, type DemoState } from "@wedom/shared";
import { escapeHtml } from "@/features/print/open-print";
import { CASH_TYPE_LABEL } from "./labels";
import { accountLabel, categoryLabel, counterpartyLabel, projectLabel } from "./lookup";

export function cashOrderHeading(tx: CashTransaction): string {
  if (tx.type === "income") return "Приходный кассовый ордер";
  if (tx.type === "expense") return "Расходный кассовый ордер";
  return CASH_TYPE_LABEL[tx.type];
}

export function cashOrderTitle(tx: CashTransaction): string {
  if (tx.type === "income") return `ПКО ${tx.number}`;
  if (tx.type === "expense") return `РКО ${tx.number}`;
  return `${CASH_TYPE_LABEL[tx.type]} ${tx.number}`;
}

/** The offline fallback of the server PDF: same fields, so paper looks the same with or without the API. */
export function cashOrderHtml(state: DemoState, tx: CashTransaction): string {
  const rows: [string, string][] = [
    ["Организация", state.tenant.name],
    ["ИНН", state.tenant.inn || "—"],
    ["Номер", tx.number],
    ["Дата", formatDate(tx.txDate)],
    [tx.counterAccountId ? "Со счёта" : "Касса / счёт", accountLabel(state, tx.accountId) || "—"],
  ];
  if (tx.counterAccountId) {
    rows.push(["На счёт", accountLabel(state, tx.counterAccountId) || "—"]);
    // An exchange pays out one currency and credits the other, so the paper must show what actually arrived.
    if (tx.type === "exchange") {
      const received = tx.currency === "USD" ? formatMoney(tx.amountTjs, "TJS") : formatMoney(tx.amountUsd, "USD");
      rows.push(["Зачислено", received]);
    }
  }
  const party = counterpartyLabel(state, tx.counterpartyId);
  if (party) rows.push(["Контрагент", party]);
  const project = projectLabel(state, tx.projectId);
  if (project) rows.push(["Объект", project]);
  const category = categoryLabel(state, tx.categoryId);
  if (category) rows.push(["Статья", category]);
  rows.push(["Сумма", formatMoney(tx.amount, tx.currency)]);
  rows.push(["Сумма прописью", amountInWords(tx.amount, tx.currency)]);
  rows.push(["Основание", tx.purpose]);
  if (tx.status === "liquidated") {
    rows.push(["Статус", `Ликвидирован: ${tx.liquidationReason ?? "причина не указана"}`]);
  }
  const body = rows
    .map(([label, value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`)
    .join("");
  return `<h1>${escapeHtml(cashOrderHeading(tx))}</h1>
<table><tbody>${body}</tbody></table>
<p style="margin-top:18px">Главный бухгалтер ____________________&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Кассир ____________________</p>`;
}
