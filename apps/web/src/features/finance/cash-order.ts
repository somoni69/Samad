import { amountInWords, formatDate, formatMoney, housingChargeOfOrder, payrollRowOfOrder, type CashTransaction, type DemoState } from "@wedom/shared";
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

/** Who handed the money over or took it, as the server form says it: a buyer, an employee, a flat's owner. */
function personOfOrder(state: DemoState, tx: CashTransaction): [string, string] | null {
  const payrollId = payrollRowOfOrder(tx);
  if (payrollId) {
    const row = state.payroll.find((item) => item.id === payrollId);
    const name = row ? state.employees.find((item) => item.id === row.employeeId)?.fullName ?? row.employeeName : null;
    return name ? ["Выдано", name] : null;
  }
  const chargeId = housingChargeOfOrder(tx);
  if (chargeId) {
    const charge = state.housingCharges.find((item) => item.id === chargeId);
    const unit = charge ? state.units.find((item) => item.id === charge.unitId) : undefined;
    const owner = charge ? state.housingOwners?.find((item) => item.unitId === charge.unitId)?.name : undefined;
    return ["Принято от", [owner, unit ? `кв. ${unit.unitNumber}` : null].filter(Boolean).join(", ") || "Собственник"];
  }
  if (tx.paymentId) {
    const payment = state.payments.find((item) => item.id === tx.paymentId);
    const client = payment ? state.clients.find((item) => item.id === payment.clientId) : undefined;
    return client ? ["Принято от", client.fullName] : null;
  }
  if (tx.id.startsWith("cash-refund-") && tx.contractId) {
    const contract = state.contracts.find((item) => item.id === tx.contractId);
    const client = contract ? state.clients.find((item) => item.id === contract.clientId) : undefined;
    return client ? ["Выдано", client.fullName] : null;
  }
  return null;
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
  const person = personOfOrder(state, tx);
  if (person) rows.push(person);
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
