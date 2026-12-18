"use client";

import { useState } from "react";
import { currentRate, formatDate, formatMoney, formatRate, sum2, type Currency } from "@wedom/shared";
import { ActionMenu, Button, DataTable, KpiGrid, PageHeader, PeriodFilter, Tabs, type DataColumn } from "@wedom/ui";
import { useCan } from "@/lib/permissions";
import { useAppState } from "@/lib/app-state";
import { escapeHtml, openPrint } from "@/features/print/open-print";
import { downloadCsv } from "./csv";
import { toCurrency } from "./convert";
import { Area, Count, Money, Percent, Qty } from "./display";
import { periodLabel } from "./labels";
import {
  accountsCsv,
  accountsModel,
  cashflowCsv,
  cashflowModel,
  categoryFlowCsv,
  categoryFlowModel,
  factCsv,
  factModel,
  forecastCsv,
  forecastModel,
  projectCsv,
  projectModel,
  settlementCsv,
  settlementModel,
  stockCsv,
  stockModel,
  type AccountTurnoverLine,
  type AssetLine,
  type CategoryLine,
  type FactLine,
  type FlowLine,
  type ProjectLine,
  type StockLine,
} from "./reports-data";

const TABS = [
  { id: "projects", label: "Сводка по объектам" },
  { id: "cashflow", label: "Финансы ДДС" },
  { id: "accounts", label: "Остатки по счетам" },
  { id: "categories", label: "Обороты по статьям" },
  { id: "settlements", label: "Взаиморасчёты" },
  { id: "stock", label: "Склад и активы" },
  { id: "fact", label: "Бюджет стройки" },
  { id: "forecast", label: "Прогноз денег" },
] as const;

type ReportTab = (typeof TABS)[number]["id"];

const TAB_TITLE = Object.fromEntries(TABS.map((item) => [item.id, item.label])) as Record<ReportTab, string>;

const NOTES: Record<ReportTab, string> = {
  projects: "Суммы договоров, оплаты и долга в сводке хранятся в долларах. Для сомони они умножаются на текущий курс покупки. Проценты от валюты не зависят.",
  cashflow: "Приход и расход взяты из проведённых ордеров: в долларах и сомони так, как они уже записаны. Переключатель выбирает эту пару, без повторного пересчёта.",
  accounts: "Остаток на начало и на конец периода, приход и расход по каждому счёту в его валюте. Обмен и перевод попадают в оборот обоих счетов. Валюта отчёта здесь не переключается: суммы разных валют не складываются.",
  categories: "Обороты по статьям за выбранный период. Обмен и перевод между счетами не приход и не расход, поэтому в отчёт не входят. Ордера без статьи собраны строкой «Без статьи».",
  settlements: "Дебиторка — остатки по договорам дольщиков, кредиторка — непогашенный остаток накладных «в долг». Проведённые оплаты поставщику уменьшают его старшие накладные в той же валюте. Строки переводятся по текущему курсу покупки.",
  stock: "Склад показан по учётной цене остатка в выбранной валюте. Имущество хранится в сомони; в доллары балансовая стоимость делится на текущий курс.",
  fact: "План — сумма бюджетов блоков ЖК в сомони, факт — проведённые расходные ордера этого ЖК в сомони, кроме возвратов покупателям и обслуживания дома. Отклонение равно факту минус план, строки складываются в итог.",
  forecast: "Ожидаемые поступления по непогашенным взносам активных договоров. Просроченные взносы и взносы позже двенадцати месяцев показаны отдельными строками и входят в итог. Обе валюты уже посчитаны по текущему курсу.",
};

export function ReportsScreen() {
  const state = useAppState();
  const can = useCan("reports");
  const [tab, setTab] = useState<ReportTab>("projects");
  const [view, setView] = useState<Currency>("USD");
  const [range, setRange] = useState({ from: "", to: "" });
  const showPeriod = tab === "cashflow" || tab === "categories" || tab === "accounts";
  const ratePoint = currentRate(state);
  const rate = ratePoint?.buyUsdToTjs ?? 0;

  function currentCsv(): string[][] {
    if (tab === "projects") return projectCsv(projectModel(state, view, rate), view);
    if (tab === "cashflow") return cashflowCsv(cashflowModel(state, view, range.from, range.to), view);
    if (tab === "accounts") return accountsCsv(accountsModel(state, range.from, range.to));
    if (tab === "categories") return categoryFlowCsv(categoryFlowModel(state, view, range.from, range.to), view);
    if (tab === "settlements") return settlementCsv(settlementModel(state, view, rate), view);
    if (tab === "stock") return stockCsv(stockModel(state, view, rate), view);
    if (tab === "fact") return factCsv(factModel(state), view, rate);
    return forecastCsv(forecastModel(state, view), view);
  }

  function exportCsv() {
    const name = tab === "projects" ? "сводка-объектов" : tab === "cashflow" ? "ддс" : tab === "accounts" ? "остатки-по-счетам" : tab === "categories" ? "обороты-по-статьям" : tab === "settlements" ? "взаиморасчёты" : tab === "stock" ? "склад-и-активы" : tab === "fact" ? "бюджет-стройки" : "прогноз";
    downloadCsv(`${name}.csv`, currentCsv());
  }

  function printReport() {
    const [head, ...body] = currentCsv();
    const period = showPeriod && (range.from || range.to)
      ? `${range.from ? formatDate(range.from) : "начало"} — ${range.to ? formatDate(range.to) : "сегодня"}`
      : "за всё время";
    const table = `<table><thead><tr>${head.map((cell) => `<th>${escapeHtml(cell)}</th>`).join("")}</tr></thead>
<tbody>${body.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    openPrint(
      TAB_TITLE[tab],
      `<h1>${escapeHtml(TAB_TITLE[tab])}</h1><p>${escapeHtml(state.tenant.name)} · ${escapeHtml(period)} · ${view}</p>${table}`,
    );
  }

  return (
    <>
      <PageHeader
        title="Аналитика и отчёты"
        actions={can.export ? <ActionMenu items={[{ label: "Печать отчёта", onSelect: printReport }, { label: "Скачать CSV", onSelect: exportCsv }]} /> : null}
      />
      <Tabs variant="segmented" label="Отчёт" tabs={[...TABS]} value={tab} onChange={(id) => setTab(isTab(id) ? id : "projects")} />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <span className="pb-1 text-[12px] text-secondary">Валюта</span>
        <Button variant={view === "USD" ? "primary" : "secondary"} onClick={() => setView("USD")}>
          USD
        </Button>
        <Button variant={view === "TJS" ? "primary" : "secondary"} onClick={() => setView("TJS")} disabled={!ratePoint}>
          TJS
        </Button>
        <span className="pb-1 text-[12px] text-secondary">
          Курс покупки <span className="num text-ink">{ratePoint ? formatRate(ratePoint.buyUsdToTjs) : "—"}</span>
        </span>
        {showPeriod ? <PeriodFilter today={state.today} from={range.from} to={range.to} onChange={setRange} /> : null}
      </div>
      <p className="mb-3 text-[13px] leading-5 text-secondary">{NOTES[tab]}</p>
      {tab === "projects" ? <ProjectReport view={view} rate={rate} /> : null}
      {tab === "cashflow" ? <CashflowReport view={view} from={range.from} to={range.to} /> : null}
      {tab === "accounts" ? <AccountsReport from={range.from} to={range.to} /> : null}
      {tab === "categories" ? <CategoryReport view={view} from={range.from} to={range.to} /> : null}
      {tab === "settlements" ? <SettlementReport view={view} rate={rate} /> : null}
      {tab === "stock" ? <StockReport view={view} rate={rate} /> : null}
      {tab === "fact" ? <FactReport view={view} rate={rate} /> : null}
      {tab === "forecast" ? <ForecastReport view={view} /> : null}
    </>
  );
}

function isTab(id: string): id is ReportTab {
  return TABS.some((tab) => tab.id === id);
}

function ProjectReport({ view, rate }: { view: Currency; rate: number }) {
  const model = projectModel(useAppState(), view, rate);
  const columns: DataColumn<ProjectLine>[] = [
    { id: "label", header: "Объект", card: "title", footer: () => "Итого", cell: (row) => <span className="whitespace-nowrap">{row.label}</span> },
    { id: "fundCount", header: "Фонд, шт", numeric: true, sortValue: (row) => row.fundCount, footer: () => <Count value={model.totals.fundCount} />, cell: (row) => <Count value={row.fundCount} /> },
    // Площади рядом со штуками — второй слой: 12 колонок не помещались на ноутбуке, «Долг» уезжал за край.
    // Они открываются из «Колонок» и всегда попадают в выгрузку.
    { id: "fundArea", header: "Фонд, м²", hideByDefault: true, numeric: true, sortValue: (row) => row.fundArea, footer: () => <Area value={model.totals.fundArea} />, cell: (row) => <Area value={row.fundArea} /> },
    { id: "soldCount", header: "Продано, шт", numeric: true, sortValue: (row) => row.soldCount, footer: () => <Count value={model.totals.soldCount} />, cell: (row) => <Count value={row.soldCount} /> },
    { id: "soldArea", header: "Продано, м²", hideByDefault: true, numeric: true, sortValue: (row) => row.soldArea, footer: () => <Area value={model.totals.soldArea} />, cell: (row) => <Area value={row.soldArea} /> },
    { id: "soldPercent", header: "Продано, %", numeric: true, sortValue: (row) => row.soldPercent, footer: () => <Percent value={model.totals.soldPercent} />, cell: (row) => <Percent value={row.soldPercent} /> },
    { id: "freeCount", header: "Свободно, шт", numeric: true, sortValue: (row) => row.freeCount, footer: () => <Count value={model.totals.freeCount} />, cell: (row) => <Count value={row.freeCount} /> },
    { id: "freeArea", header: "Свободно, м²", hideByDefault: true, numeric: true, sortValue: (row) => row.freeArea, footer: () => <Area value={model.totals.freeArea} />, cell: (row) => <Area value={row.freeArea} /> },
    { id: "contract", header: `Договоры, ${view}`, numeric: true, sortValue: (row) => row.contractSum, footer: () => <Money value={model.totals.contractSum} currency={view} />, cell: (row) => <Money value={row.contractSum} currency={view} /> },
    { id: "paid", header: `Оплачено, ${view}`, headerHint: "Проведённые платежи по действующим договорам по курсу дня платежа, как в разделе «Платежи». Платежи по расторгнутым договорам не входят.", numeric: true, sortValue: (row) => row.paidSum, footer: () => <Money value={model.totals.paidSum} currency={view} />, cell: (row) => <Money value={row.paidSum} currency={view} /> },
    { id: "revenue", header: "Оплата, %", numeric: true, sortValue: (row) => row.revenuePercent, footer: () => <Percent value={model.totals.revenuePercent} />, cell: (row) => <Percent value={row.revenuePercent} /> },
    { id: "debt", header: `Долг, ${view}`, numeric: true, sortValue: (row) => row.debtSum, footer: () => <Money value={model.totals.debtSum} currency={view} />, cell: (row) => <Money value={row.debtSum} currency={view} /> },
  ];
  return (
    <>
      <DataTable rows={model.rows} columns={columns} getRowId={(row) => row.id} empty="Нет объектов" />
      <p className="mt-2 text-[12px] text-secondary">
        «Оплачено» — проведённые платежи по действующим договорам в пересчёте по курсу дня платежа, как в разделе «Платежи». Платежи по расторгнутым договорам сюда не входят.
        «Договоры» и «Долг» пересчитаны по текущему курсу.
      </p>
    </>
  );
}

function CashflowReport({ view, from, to }: { view: Currency; from: string; to: string }) {
  const model = cashflowModel(useAppState(), view, from, to);
  const columns: DataColumn<FlowLine>[] = [
    { id: "month", header: "Месяц", sortValue: (row) => row.month, footer: () => "Итого", cell: (row) => periodLabel(row.month) },
    { id: "income", header: `Приход, ${view}`, numeric: true, sortValue: (row) => row.income, footer: () => <Money value={model.totals.income} currency={view} />, cell: (row) => <Money value={row.income} currency={view} /> },
    { id: "expense", header: `Расход, ${view}`, numeric: true, sortValue: (row) => row.expense, footer: () => <Money value={model.totals.expense} currency={view} />, cell: (row) => <Money value={row.expense} currency={view} /> },
    { id: "net", header: `Сальдо, ${view}`, numeric: true, sortValue: (row) => row.net, footer: () => <Money value={model.totals.net} currency={view} />, cell: (row) => <Money value={row.net} currency={view} /> },
  ];
  return <DataTable rows={model.rows} columns={columns} getRowId={(row) => row.id} empty="Нет движений" />;
}

function AccountsReport({ from, to }: { from: string; to: string }) {
  const model = accountsModel(useAppState(), from, to);
  const columns: DataColumn<AccountTurnoverLine>[] = [
    { id: "name", header: "Счёт", sortValue: (row) => row.name, footer: () => "Итого", cell: (row) => <span className="whitespace-nowrap">{row.name}</span> },
    { id: "type", header: "Тип", width: "112px", sortValue: (row) => row.type, cell: (row) => row.type },
    { id: "opening", header: "Остаток на начало", numeric: true, sortValue: (row) => row.opening, footer: () => model.totals.opening, cell: (row) => <Money value={row.opening} currency={row.currency} /> },
    { id: "inflow", header: "Приход", numeric: true, sortValue: (row) => row.inflow, footer: () => model.totals.inflow, cell: (row) => <Money value={row.inflow} currency={row.currency} /> },
    { id: "outflow", header: "Расход", numeric: true, sortValue: (row) => row.outflow, footer: () => model.totals.outflow, cell: (row) => <Money value={row.outflow} currency={row.currency} /> },
    { id: "closing", header: "Остаток на конец", numeric: true, sortValue: (row) => row.closing, footer: () => model.totals.closing, cell: (row) => <Money value={row.closing} currency={row.currency} /> },
  ];
  return <DataTable rows={model.rows} columns={columns} getRowId={(row) => row.id} empty="Нет счетов" />;
}

function CategoryReport({ view, from, to }: { view: Currency; from: string; to: string }) {
  const model = categoryFlowModel(useAppState(), view, from, to);
  const kindLabel = (kind: CategoryLine["kind"]) => (kind === "income" ? "приход" : kind === "expense" ? "расход" : "смешанная");
  const columns: DataColumn<CategoryLine>[] = [
    { id: "label", header: "Статья", card: "title", footer: () => "Итого", cell: (row) => <span className="whitespace-nowrap">{row.label}</span> },
    { id: "kind", header: "Тип", width: "128px", card: "sub", cell: (row) => kindLabel(row.kind) },
    { id: "income", header: `Приход, ${view}`, numeric: true, sortValue: (row) => row.income, footer: () => <Money value={model.totals.income} currency={view} />, cell: (row) => <Money value={row.income} currency={view} /> },
    { id: "expense", header: `Расход, ${view}`, numeric: true, sortValue: (row) => row.expense, footer: () => <Money value={model.totals.expense} currency={view} />, cell: (row) => <Money value={row.expense} currency={view} /> },
    { id: "net", header: `Сальдо, ${view}`, numeric: true, sortValue: (row) => row.net, footer: () => <Money value={model.totals.net} currency={view} />, cell: (row) => <Money value={row.net} currency={view} /> },
  ];
  return (
    <>
      <KpiGrid
        items={[
          { label: "Приход", value: formatMoney(model.totals.income, view) },
          { label: "Расход", value: formatMoney(model.totals.expense, view) },
          { label: "Сальдо", value: formatMoney(model.totals.net, view), hint: "приход минус расход" },
        ]}
      />
      <DataTable rows={model.rows} columns={columns} getRowId={(row) => row.id} empty="Нет оборотов за период" />
    </>
  );
}

function SettlementReport({ view, rate }: { view: Currency; rate: number }) {
  const model = settlementModel(useAppState(), view, rate);
  const kindColumns: DataColumn<(typeof model.kinds)[number]>[] = [
    { id: "kind", header: "Тип", card: "title", footer: () => "Итого", cell: (row) => row.kind },
    { id: "count", header: "Документов", numeric: true, card: "value", footer: () => <Count value={model.kinds.reduce((acc, row) => acc + row.count, 0)} />, cell: (row) => <Count value={row.count} /> },
    { id: "amount", header: `Остаток, ${view}`, numeric: true, card: "value", footer: () => <Money value={model.debtTotal} currency={view} />, cell: (row) => <Money value={row.amount} currency={view} /> },
  ];
  const payableColumns: DataColumn<(typeof model.payables)[number]>[] = [
    { id: "supplier", header: "Поставщик", card: "title", footer: () => "Итого", cell: (row) => row.supplier || "—" },
    { id: "project", header: "Объект", card: "sub", cell: (row) => row.projectName || "—" },
    { id: "date", header: "Дата", card: "value", cell: (row) => <span className="num whitespace-nowrap">{formatDate(row.date)}</span> },
    { id: "doc", header: "Документ", card: "detail", cell: (row) => row.doc },
    { id: "currency", header: "Валюта", card: "detail", cell: (row) => row.currency },
    { id: "amount", header: "Начислено", numeric: true, card: "detail", cell: (row) => <Money value={row.amount} currency={row.currency} /> },
    { id: "paid", header: "Оплачено", numeric: true, card: "detail", cell: (row) => <Money value={row.paid} currency={row.currency} /> },
    { id: "remaining", header: "Остаток", numeric: true, card: "value", cell: (row) => <Money value={row.remaining} currency={row.currency} /> },
    {
      id: "view",
      header: `Остаток, ${view}`,
      headerHint: `Долг в валюте накладной, пересчитанный по текущему курсу ${formatRate(rate)}. В «Накладных» сумма в другой валюте — по курсу дня накладной, поэтому цифры отличаются.`,
      numeric: true,
      footer: () => <Money value={model.payableTotal} currency={view} />,
      cell: (row) => <Money value={row.viewAmount} currency={view} />,
    },
  ];
  return (
    <>
      <KpiGrid
        items={[
          { label: "Дебиторка", value: formatMoney(model.debtTotal, view), hint: "остаток реестра долгов" },
          { label: "Кредиторка", value: formatMoney(model.payableTotal, view), hint: `непогашенный остаток по текущему курсу ${formatRate(rate)}` },
          { label: "Дебиторка минус кредиторка", value: formatMoney(model.delta, view) },
        ]}
      />
      <h2 className="mb-2 wedom-block-title">Дебиторка по типам</h2>
      <DataTable rows={model.kinds} columns={kindColumns} getRowId={(row) => row.id} empty="Нет долгов" />
      <h2 className="mb-2 mt-4 wedom-block-title">Кредиторка</h2>
      <DataTable rows={model.payables} columns={payableColumns} getRowId={(row) => row.id} empty="Нет накладных в долг" />
    </>
  );
}

function StockReport({ view, rate }: { view: Currency; rate: number }) {
  const model = stockModel(useAppState(), view, rate);
  const stockColumns: DataColumn<StockLine>[] = [
    { id: "project", header: "Объект", card: "sub", footer: () => "Итого", cell: (row) => row.project },
    { id: "material", header: "Материал", card: "title", sortValue: (row) => row.material, cell: (row) => row.material },
    { id: "unit", header: "Ед.", width: "72px", card: "detail", cell: (row) => row.unit },
    { id: "qty", header: "Количество", numeric: true, sortValue: (row) => row.quantity, cell: (row) => <Qty value={row.quantity} /> },
    { id: "price", header: `Цена, ${view}`, numeric: true, sortValue: (row) => row.price, cell: (row) => <Money value={row.price} currency={view} /> },
    {
      id: "value",
      header: `Стоимость, ${view}`,
      numeric: true,
      sortValue: (row) => row.value,
      footer: () => <Money value={sum2(model.stocks.map((row) => row.value))} currency={view} />,
      cell: (row) => <Money value={row.value} currency={view} />,
    },
  ];
  const assetColumns: DataColumn<AssetLine>[] = [
    { id: "name", header: "Наименование", card: "title", footer: () => "Итого", cell: (row) => row.name },
    { id: "no", header: "Инв. номер", card: "detail", cell: (row) => <span className="num">{row.inventoryNo}</span> },
    { id: "mol", header: "МОЛ", card: "detail", cell: (row) => row.mol },
    { id: "location", header: "Место", card: "detail", cell: (row) => row.location },
    { id: "project", header: "Объект", card: "sub", cell: (row) => row.project },
    { id: "book", header: `Баланс, ${view}`, numeric: true, sortValue: (row) => row.book, footer: () => <Money value={model.bookTotal} currency={view} />, cell: (row) => <Money value={row.book} currency={view} /> },
    { id: "dep", header: `Износ, ${view}`, numeric: true, sortValue: (row) => row.depreciation, footer: () => <Money value={model.depreciationTotal} currency={view} />, cell: (row) => <Money value={row.depreciation} currency={view} /> },
    { id: "left", header: `Остаток, ${view}`, numeric: true, sortValue: (row) => row.residual, footer: () => <Money value={model.residualTotal} currency={view} />, cell: (row) => <Money value={row.residual} currency={view} /> },
  ];
  return (
    <>
      <KpiGrid
        items={[
          { label: "Склад", value: formatMoney(model.stockTotal, view) },
          { label: "Имущество", value: formatMoney(model.bookTotal, view) },
          { label: "Остаток имущества", value: formatMoney(model.residualTotal, view) },
          { label: "Склад + имущество", value: formatMoney(model.combined, view), hint: "учётная цена склада и балансовая стоимость" },
        ]}
      />
      <h2 className="mb-2 wedom-block-title">Склад</h2>
      <DataTable rows={model.stocks} columns={stockColumns} getRowId={(row) => row.id} empty="Нет остатков" />
      <h2 className="mb-2 mt-4 wedom-block-title">Имущество</h2>
      <DataTable rows={model.assets} columns={assetColumns} getRowId={(row) => row.id} empty="Нет имущества" />
    </>
  );
}

/** Бюджет стройки ведётся в сомони; при выборе USD суммы пересчитываются по текущему курсу. */
function FactReport({ view: wanted, rate }: { view: Currency; rate: number }) {
  // Без курса пересчитать нельзя: тогда честно остаёмся в сомони.
  const view: Currency = rate > 0 ? wanted : "TJS";
  const model = factModel(useAppState());
  const money = (value: number) => toCurrency(value, "TJS", view, rate);
  const hint = view === "TJS" ? undefined : `Бюджет ведётся в сомони, пересчитан по текущему курсу ${formatRate(rate)}`;
  const columns: DataColumn<FactLine>[] = [
    {
      id: "label",
      header: "ЖК",
      sortValue: (row) => row.label,
      footer: () => "Итого",
      cell: (row) => <span className="whitespace-nowrap">{row.label}</span>,
    },
    ...(["plan", "fact", "variance"] as const).map((key): DataColumn<FactLine> => ({
      id: key,
      header: `${{ plan: "План", fact: "Факт", variance: "Отклонение" }[key]}, ${view}`,
      headerHint: hint,
      numeric: true,
      sortValue: (row) => row[key],
      footer: () => <Money value={money(model.totals[key])} currency={view} />,
      cell: (row) => <Money value={money(row[key])} currency={view} />,
    })),
  ];
  return <DataTable rows={model.rows} columns={columns} getRowId={(row) => row.id} empty="Нет блоков" />;
}

function ForecastReport({ view }: { view: Currency }) {
  const model = forecastModel(useAppState(), view);
  const columns: DataColumn<(typeof model.rows)[number]>[] = [
    {
      id: "month",
      header: "Месяц",
      sortValue: (row) => (row.id === "overdue" ? "" : row.label),
      footer: () => "Итого",
      cell: (row) => (row.id === "overdue" ? <span className="text-bad-ink">{row.label}</span> : row.label),
    },
    {
      id: "amount",
      header: `Ожидаемые поступления, ${view}`,
      numeric: true,
      sortValue: (row) => row.amount,
      footer: () => <Money value={model.total} currency={view} />,
      cell: (row) => (
        <span className={row.id === "overdue" ? "text-bad-ink" : undefined}>
          <Money value={row.amount} currency={view} />
        </span>
      ),
    },
  ];
  return <DataTable rows={model.rows} columns={columns} getRowId={(row) => row.id} empty="Нет ожидаемых поступлений" />;
}
