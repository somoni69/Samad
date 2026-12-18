import {
  add2,
  cashflow,
  constructionFact,
  debtRows,
  formatArea,
  formatDate,
  formatMoney,
  formatQty,
  moneyForecast,
  mul2,
  payableRows,
  projectSummary,
  round2,
  stockValue,
  sub2,
  sum2,
  type Currency,
  type AppState,
} from "@wedom/shared";
import { cashStatement } from "./cash-statement";
import { toCurrency } from "./convert";
import { ACCOUNT_TYPE_LABEL, formatCount, formatCurrencyTotals, percentText, periodLabel } from "./labels";
import { employeeLabel, categoryLabel, projectLabel } from "./lookup";

export interface ProjectLine {
  id: string;
  label: string;
  fundCount: number;
  fundArea: number;
  soldCount: number;
  soldArea: number;
  soldPercent: number;
  freeCount: number;
  freeArea: number;
  contractSum: number;
  paidSum: number;
  revenuePercent: number;
  debtSum: number;
  contractSumUsd: number;
  paidUsd: number;
}

export interface ProjectModel {
  rows: ProjectLine[];
  totals: {
    fundCount: number;
    fundArea: number;
    soldCount: number;
    soldArea: number;
    soldPercent: number;
    freeCount: number;
    freeArea: number;
    contractSum: number;
    paidSum: number;
    revenuePercent: number;
    debtSum: number;
  };
}

export function projectModel(state: AppState, view: Currency, rate: number): ProjectModel {
  const rows = projectSummary(state).map((row) => ({
    id: row.id,
    label: row.label,
    fundCount: row.fundCount,
    fundArea: row.fundArea,
    soldCount: row.soldCount,
    soldArea: row.soldArea,
    soldPercent: row.soldPercent,
    freeCount: row.freeCount,
    freeArea: row.freeArea,
    contractSum: toCurrency(row.contractSumUsd, "USD", view, rate),
    paidSum: view === "USD" ? row.paidUsd : row.paidTjs,
    revenuePercent: row.revenuePercent,
    debtSum: toCurrency(row.debtUsd, "USD", view, rate),
    contractSumUsd: row.contractSumUsd,
    paidUsd: row.paidUsd,
  }));
  const fundCount = rows.reduce((acc, row) => acc + row.fundCount, 0);
  const soldCount = rows.reduce((acc, row) => acc + row.soldCount, 0);
  const freeCount = rows.reduce((acc, row) => acc + row.freeCount, 0);
  const contractUsd = sum2(rows.map((row) => row.contractSumUsd));
  const paidUsd = sum2(rows.map((row) => row.paidUsd));
  return {
    rows,
    totals: {
      fundCount,
      fundArea: sum2(rows.map((row) => row.fundArea)),
      soldCount,
      soldArea: sum2(rows.map((row) => row.soldArea)),
      soldPercent: fundCount ? round2((soldCount / fundCount) * 100) : 0,
      freeCount,
      freeArea: sum2(rows.map((row) => row.freeArea)),
      contractSum: sum2(rows.map((row) => row.contractSum)),
      paidSum: sum2(rows.map((row) => row.paidSum)),
      revenuePercent: contractUsd ? round2((paidUsd / contractUsd) * 100) : 0,
      debtSum: sum2(rows.map((row) => row.debtSum)),
    },
  };
}

export function projectCsv(model: ProjectModel, view: Currency) {
  const headers = [
    "Объект",
    "Фонд, шт",
    "Фонд, м²",
    "Продано, шт",
    "Продано, м²",
    "Продано, %",
    "Свободно, шт",
    "Свободно, м²",
    `Договоры, ${view}`,
    `Оплачено, ${view}`,
    "Оплата, %",
    `Долг, ${view}`,
  ];
  return [
    headers,
    ...model.rows.map((row) => [
      row.label,
      formatCount(row.fundCount),
      formatArea(row.fundArea),
      formatCount(row.soldCount),
      formatArea(row.soldArea),
      percentText(row.soldPercent),
      formatCount(row.freeCount),
      formatArea(row.freeArea),
      formatMoney(row.contractSum, view),
      formatMoney(row.paidSum, view),
      percentText(row.revenuePercent),
      formatMoney(row.debtSum, view),
    ]),
    [
      "Итого",
      formatCount(model.totals.fundCount),
      formatArea(model.totals.fundArea),
      formatCount(model.totals.soldCount),
      formatArea(model.totals.soldArea),
      percentText(model.totals.soldPercent),
      formatCount(model.totals.freeCount),
      formatArea(model.totals.freeArea),
      formatMoney(model.totals.contractSum, view),
      formatMoney(model.totals.paidSum, view),
      percentText(model.totals.revenuePercent),
      formatMoney(model.totals.debtSum, view),
    ],
  ];
}

export interface FlowLine {
  id: string;
  month: string;
  income: number;
  expense: number;
  net: number;
}

export function cashflowModel(state: AppState, view: Currency, from = "", to = "") {
  const fromMonth = from.slice(0, 7);
  const toMonth = to.slice(0, 7);
  const rows: FlowLine[] = cashflow(state)
    .filter((row) => (!fromMonth || row.month >= fromMonth) && (!toMonth || row.month <= toMonth))
    .map((row) => {
      const income = view === "USD" ? row.incomeUsd : row.incomeTjs;
      const expense = view === "USD" ? row.expenseUsd : row.expenseTjs;
      return { id: row.month, month: row.month, income, expense, net: sub2(income, expense) };
    });
  const income = sum2(rows.map((row) => row.income));
  const expense = sum2(rows.map((row) => row.expense));
  return { rows, totals: { income, expense, net: sub2(income, expense) } };
}

export function cashflowCsv(model: ReturnType<typeof cashflowModel>, view: Currency) {
  return [
    ["Месяц", `Приход, ${view}`, `Расход, ${view}`, `Сальдо, ${view}`],
    ...model.rows.map((row) => [periodLabel(row.month), formatMoney(row.income, view), formatMoney(row.expense, view), formatMoney(row.net, view)]),
    ["Итого", formatMoney(model.totals.income, view), formatMoney(model.totals.expense, view), formatMoney(model.totals.net, view)],
  ];
}

export interface CategoryLine {
  id: string;
  label: string;
  kind: "income" | "expense" | "mixed";
  income: number;
  expense: number;
  net: number;
}

/** Turnover per cash category: exchange and transfer legs move money between accounts, so they are not a flow. */
export function categoryFlowModel(state: AppState, view: Currency, from = "", to = "") {
  const buckets = new Map<string, { label: string; income: number; expense: number; kinds: Set<"income" | "expense"> }>();
  for (const tx of state.cashTx) {
    if (tx.status !== "posted") continue;
    if (tx.type !== "income" && tx.type !== "expense") continue;
    const day = tx.txDate.slice(0, 10);
    if (from && day < from) continue;
    if (to && day > to) continue;
    const id = tx.categoryId ?? "none";
    const label = tx.categoryId ? categoryLabel(state, tx.categoryId) || "Удалённая статья" : "Без статьи";
    const bucket = buckets.get(id) ?? { label, income: 0, expense: 0, kinds: new Set<"income" | "expense">() };
    const amount = view === "USD" ? tx.amountUsd : tx.amountTjs;
    if (tx.type === "income") {
      bucket.income = add2(bucket.income, amount);
      bucket.kinds.add("income");
    } else {
      bucket.expense = add2(bucket.expense, amount);
      bucket.kinds.add("expense");
    }
    buckets.set(id, bucket);
  }
  const rows: CategoryLine[] = [...buckets.entries()]
    .map(([id, bucket]) => ({
      id,
      label: bucket.label,
      kind: bucket.kinds.size > 1 ? ("mixed" as const) : bucket.kinds.has("income") ? ("income" as const) : ("expense" as const),
      income: round2(bucket.income),
      expense: round2(bucket.expense),
      net: sub2(bucket.income, bucket.expense),
    }))
    .sort((a, b) => sum2([b.income, b.expense]) - sum2([a.income, a.expense]) || a.label.localeCompare(b.label, "ru"));
  const income = sum2(rows.map((row) => row.income));
  const expense = sum2(rows.map((row) => row.expense));
  return { rows, totals: { income, expense, net: sub2(income, expense) } };
}

export function categoryFlowCsv(model: ReturnType<typeof categoryFlowModel>, view: Currency) {
  const kindLabel = (kind: CategoryLine["kind"]) => (kind === "income" ? "приход" : kind === "expense" ? "расход" : "смешанная");
  return [
    ["Статья", "Тип", `Приход, ${view}`, `Расход, ${view}`, `Сальдо, ${view}`],
    ...model.rows.map((row) => [
      row.label,
      kindLabel(row.kind),
      formatMoney(row.income, view),
      formatMoney(row.expense, view),
      formatMoney(row.net, view),
    ]),
    ["Итого", "", formatMoney(model.totals.income, view), formatMoney(model.totals.expense, view), formatMoney(model.totals.net, view)],
  ];
}

const KIND_ORDER = ["дольщик", "поставщик", "сотрудник", "прочий долг"] as const;

export interface SettlementModel {
  debtTotal: number;
  payableTotal: number;
  delta: number;
  kinds: { id: string; kind: string; count: number; amount: number }[];
  payables: {
    id: string;
    supplier: string;
    projectName: string;
    date: string;
    doc: string;
    currency: Currency;
    amount: number;
    paid: number;
    remaining: number;
    viewAmount: number;
  }[];
}

export function settlementModel(state: AppState, view: Currency, rate: number): SettlementModel {
  // debtRows is the whole debt register and already carries supplier invoices; the payables block below
  // repeats them, so receivables must be counted from customer debts only.
  const debts = debtRows(state).filter((row) => row.kind !== "поставщик");
  const payables = payableRows(state)
    .filter((row) => row.remaining > 0.001)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));
  const debtTotal = sum2(debts.map((row) => toCurrency(row.remaining, row.currency, view, rate)));
  const payableTotal = sum2(payables.map((row) => toCurrency(row.remaining, row.currency, view, rate)));
  return {
    debtTotal,
    payableTotal,
    delta: sub2(debtTotal, payableTotal),
    kinds: KIND_ORDER.map((kind) => {
      const items = debts.filter((row) => row.kind === kind);
      return {
        id: kind,
        kind,
        count: items.length,
        amount: sum2(items.map((row) => toCurrency(row.remaining, row.currency, view, rate))),
      };
    }).filter((row) => row.count > 0),
    payables: payables.map((row) => ({
      id: row.id,
      supplier: row.supplier,
      projectName: row.projectName,
      date: row.date,
      doc: `${row.number} · ${row.supplierDoc}`,
      currency: row.currency,
      amount: row.amount,
      paid: row.paid,
      remaining: row.remaining,
      viewAmount: toCurrency(row.remaining, row.currency, view, rate),
    })),
  };
}

export function settlementCsv(model: SettlementModel, view: Currency) {
  return [
    ["Показатель", `Сумма, ${view}`],
    ["Дебиторка, остаток", formatMoney(model.debtTotal, view)],
    ["Кредиторка", formatMoney(model.payableTotal, view)],
    ["Дебиторка минус кредиторка", formatMoney(model.delta, view)],
    [],
    ["Тип", "Документов", `Остаток, ${view}`],
    ...model.kinds.map((row) => [row.kind, formatCount(row.count), formatMoney(row.amount, view)]),
    [],
    ["Поставщик", "Объект", "Дата", "Документ", "Валюта", "Начислено", "Оплачено", "Остаток", `Остаток в ${view}`],
    ...model.payables.map((row) => [
      row.supplier,
      row.projectName,
      formatDate(row.date),
      row.doc,
      row.currency,
      formatMoney(row.amount, row.currency),
      formatMoney(row.paid, row.currency),
      formatMoney(row.remaining, row.currency),
      formatMoney(row.viewAmount, view),
    ]),
  ];
}

export interface StockLine {
  id: string;
  project: string;
  material: string;
  unit: string;
  quantity: number;
  price: number;
  value: number;
}

export interface AssetLine {
  id: string;
  name: string;
  inventoryNo: string;
  mol: string;
  location: string;
  project: string;
  book: number;
  depreciation: number;
  residual: number;
}

export function stockModel(state: AppState, view: Currency, rate: number) {
  const stock = stockValue(state);
  const stocks: StockLine[] = state.stocks
    .map((row) => {
      const price = view === "USD" ? row.avgPriceUsd : row.avgPriceTjs;
      return {
        id: row.id,
        project: projectLabel(state, row.projectId) || "—",
        material: row.material,
        unit: row.unit,
        quantity: row.quantity,
        price,
        value: mul2(row.quantity, price),
      };
    })
    .sort((a, b) => a.project.localeCompare(b.project, "ru") || a.material.localeCompare(b.material, "ru"));
  const assets: AssetLine[] = state.assets
    .map((asset) => {
      const book = toCurrency(asset.bookValueTjs, "TJS", view, rate);
      const depreciation = toCurrency(asset.depreciationTjs, "TJS", view, rate);
      return {
        id: asset.id,
        name: asset.name,
        inventoryNo: asset.inventoryNo,
        mol: employeeLabel(state, asset.molId) || "—",
        location: asset.location,
        project: projectLabel(state, asset.projectId) || "—",
        book,
        depreciation,
        residual: sub2(book, depreciation),
      };
    })
    .sort((a, b) => a.inventoryNo.localeCompare(b.inventoryNo, "ru", { numeric: true }));
  const bookTotal = sum2(assets.map((row) => row.book));
  const stockTotal = view === "USD" ? stock.usd : stock.tjs;
  return {
    stockTotal,
    bookTotal,
    depreciationTotal: sum2(assets.map((row) => row.depreciation)),
    residualTotal: sum2(assets.map((row) => row.residual)),
    combined: add2(stockTotal, bookTotal),
    stocks,
    assets,
  };
}

export function stockCsv(model: ReturnType<typeof stockModel>, view: Currency) {
  return [
    ["Склад"],
    ["Объект", "Материал", "Ед.", "Количество", `Цена, ${view}`, `Стоимость, ${view}`],
    ...model.stocks.map((row) => [row.project, row.material, row.unit, formatQty(row.quantity), formatMoney(row.price, view), formatMoney(row.value, view)]),
    ["Итого", "", "", "", "", formatMoney(sum2(model.stocks.map((row) => row.value)), view)],
    [],
    ["Имущество"],
    ["Наименование", "Инв. номер", "МОЛ", "Место", "Объект", `Баланс, ${view}`, `Износ, ${view}`, `Остаток, ${view}`],
    ...model.assets.map((row) => [
      row.name,
      row.inventoryNo,
      row.mol,
      row.location,
      row.project,
      formatMoney(row.book, view),
      formatMoney(row.depreciation, view),
      formatMoney(row.residual, view),
    ]),
    ["Итого", "", "", "", "", formatMoney(model.bookTotal, view), formatMoney(model.depreciationTotal, view), formatMoney(model.residualTotal, view)],
  ];
}

export interface FactLine {
  id: string;
  label: string;
  plan: number;
  fact: number;
  variance: number;
}

export interface FactModel {
  rows: FactLine[];
  totals: {
    plan: number;
    fact: number;
    variance: number;
  };
}

export function factModel(state: AppState): FactModel {
  // Refunds to buyers and upkeep of delivered houses carry a project too, but they are not construction.
  const factTjs = constructionFact(state);

  // Cash orders carry projectId only, so both plan and fact are reported per project: repeating the
  // project's fact on every block would make per-row variances and their sum disagree with the total.
  const rows = [...new Set(state.blocks.map((block) => block.projectId))]
    .map((projectId) => {
      const plan = sum2(state.blocks.filter((block) => block.projectId === projectId).map((block) => block.plannedBudgetTjs));
      const fact = factTjs.get(projectId) ?? 0;
      return {
        id: projectId,
        projectId,
        label: projectLabel(state, projectId) || "—",
        plan,
        fact,
        variance: sub2(fact, plan),
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, "ru"));

  const plan = sum2(rows.map((row) => row.plan));
  const fact = sum2(rows.map((row) => row.fact));
  return {
    rows,
    totals: { plan, fact, variance: sub2(fact, plan) },
  };
}

export function factCsv(model: FactModel, view: Currency = "TJS", rate = 0) {
  const money = (value: number) => formatMoney(toCurrency(value, "TJS", view, rate), view);
  return [
    ["ЖК", `План, ${view}`, `Факт, ${view}`, `Отклонение, ${view}`],
    ...model.rows.map((row) => [row.label, money(row.plan), money(row.fact), money(row.variance)]),
    ["Итого", money(model.totals.plan), money(model.totals.fact), money(model.totals.variance)],
  ];
}

export function forecastModel(state: AppState, view: Currency) {
  const forecast = moneyForecast(state);
  const overdue = view === "USD" ? forecast.overdue.usd : forecast.overdue.tjs;
  const rows = [
    ...(overdue > 0 ? [{ id: "overdue", label: "Просрочено", amount: overdue }] : []),
    ...forecast.rows.map((row) => ({
      id: row.month,
      label: periodLabel(row.month),
      amount: view === "USD" ? row.usd : row.tjs,
    })),
    // Months after the twelfth are one row: the total must equal what the buyers still owe by schedule.
    ...((view === "USD" ? forecast.later.usd : forecast.later.tjs) > 0
      ? [{ id: "later", label: "Позже", amount: view === "USD" ? forecast.later.usd : forecast.later.tjs }]
      : []),
  ];
  return { rows, total: sum2(rows.map((row) => row.amount)) };
}

export function forecastCsv(model: ReturnType<typeof forecastModel>, view: Currency) {
  return [
    ["Месяц", `Ожидаемые поступления, ${view}`],
    ...model.rows.map((row) => [row.label, formatMoney(row.amount, view)]),
    ["Итого", formatMoney(model.total, view)],
  ];
}

export interface AccountTurnoverLine {
  id: string;
  name: string;
  type: string;
  currency: Currency;
  opening: number;
  inflow: number;
  outflow: number;
  closing: number;
}

/** Оборотная ведомость: every account keeps its own currency, so the rows are not converted and totals stay per currency. */
export function accountsModel(state: AppState, from = "", to = "") {
  const rows: AccountTurnoverLine[] = state.accounts
    .map((account) => {
      const turnover = cashStatement(state, account.id, from, to);
      return {
        id: account.id,
        name: account.name,
        type: ACCOUNT_TYPE_LABEL[account.type],
        currency: account.currency,
        opening: turnover.opening,
        inflow: turnover.inflow,
        outflow: turnover.outflow,
        closing: turnover.closing,
      };
    })
    .sort((a, b) => a.currency.localeCompare(b.currency) || a.name.localeCompare(b.name, "ru"));
  const total = (pick: (row: AccountTurnoverLine) => number) => formatCurrencyTotals(rows.map((row) => ({ currency: row.currency, amount: pick(row) })));
  return {
    rows,
    totals: { opening: total((row) => row.opening), inflow: total((row) => row.inflow), outflow: total((row) => row.outflow), closing: total((row) => row.closing) },
  };
}

export function accountsCsv(model: ReturnType<typeof accountsModel>) {
  const money = (value: number, currency: Currency) => formatMoney(value, currency);
  // Totals per currency: the print and the file used to stop at the last account, without the line the screen shows.
  const totals = (["USD", "TJS"] as const)
    .map((currency) => ({ currency, rows: model.rows.filter((row) => row.currency === currency) }))
    .filter((group) => group.rows.length > 0)
    .map((group) => [
      `Итого ${group.currency}`,
      "",
      group.currency,
      money(sum2(group.rows.map((row) => row.opening)), group.currency),
      money(sum2(group.rows.map((row) => row.inflow)), group.currency),
      money(sum2(group.rows.map((row) => row.outflow)), group.currency),
      money(sum2(group.rows.map((row) => row.closing)), group.currency),
    ]);
  return [
    ["Счёт", "Тип", "Валюта", "Остаток на начало", "Приход", "Расход", "Остаток на конец"],
    ...model.rows.map((row) => [row.name, row.type, row.currency, money(row.opening, row.currency), money(row.inflow, row.currency), money(row.outflow, row.currency), money(row.closing, row.currency)]),
    ...totals,
  ];
}
