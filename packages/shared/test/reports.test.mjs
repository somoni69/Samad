// Report figures shared by the screens: the reports must agree with each other and with the documents behind them.
import assert from "node:assert/strict";
import { test } from "node:test";
import shared from "../dist/index.js";

const { cashflow, constructionFact, contractFacts, createInitialState, currentRate, debtRows, moneyForecast, projectSummary, round2, sum2 } = shared;

test("демо: ДДС = ордера, долг сводки = дебиторка, прогноз = неоплаченный график", () => {
  const state = createInitialState();
  const rate = currentRate(state).buyUsdToTjs;
  const usd = (amount, currency) => (currency === "USD" ? amount : round2(amount / rate));
  const posted = state.cashTx.filter((tx) => tx.status === "posted");
  const flow = cashflow(state);
  assert.equal(sum2(flow.map((row) => row.incomeTjs)), sum2(posted.filter((tx) => tx.type === "income").map((tx) => tx.amountTjs)));
  assert.equal(sum2(flow.map((row) => row.expenseUsd)), sum2(posted.filter((tx) => tx.type === "expense").map((tx) => tx.amountUsd)));
  const debt = debtRows(state).filter((row) => row.kind === "дольщик");
  assert.equal(sum2(projectSummary(state).map((row) => row.debtUsd)), sum2(debt.map((row) => usd(row.remaining, row.currency))));
  const forecast = moneyForecast(state);
  const remaining = sum2(state.contracts.filter((row) => row.status === "active").map((row) => usd(contractFacts(state, row, state.today).remaining, row.currency)));
  assert.ok(Math.abs(sum2([...forecast.rows.map((row) => row.usd), forecast.overdue.usd, forecast.later.usd]) - remaining) < 0.05);
});

test("прогноз: взносы после двенадцатого месяца не пропадают, а идут строкой «позже»", () => {
  const state = createInitialState();
  const contract = { ...state.contracts.find((row) => row.status === "active"), id: "c-long", status: "active", currency: "USD" };
  const items = Array.from({ length: 30 }, (_, index) => {
    const month = new Date(Date.UTC(2027, index, 15)).toISOString().slice(0, 10);
    return { id: `s-${index}`, contractId: "c-long", installmentNumber: index + 1, dueDate: month, plannedAmount: 100, paidAmount: 0 };
  });
  const only = { ...state, contracts: [contract], scheduleItems: items };
  const forecast = moneyForecast(only);
  assert.equal(forecast.rows.length, 12);
  assert.equal(sum2(forecast.rows.map((row) => row.usd)), 1200);
  assert.equal(forecast.later.usd, 1800);
});

test("бюджет стройки: возврат покупателю и обслуживание дома — не стройка", () => {
  const state = createInitialState();
  const project = state.projects[0].id;
  const base = { status: "posted", type: "expense", projectId: project, currency: "TJS", exchangeRate: 1, amountUsd: 0, balanceAfter: 0, counterAccountId: null, counterpartyId: null, liquidationReason: null, liquidatedBy: null, paymentId: null, txDate: state.today, number: "КО-1", accountId: state.accounts[0].id, purpose: "" };
  const orders = [
    { ...base, id: "cash-work", amount: 1000, amountTjs: 1000, categoryId: null, contractId: null },
    { ...base, id: "cash-refund-1", amount: 700, amountTjs: 700, categoryId: null, contractId: "c-1" },
    { ...base, id: "cash-house", amount: 300, amountTjs: 300, categoryId: "cat-house", contractId: null },
  ];
  assert.equal(constructionFact({ ...state, cashTx: orders }).get(project), 1000);
});
