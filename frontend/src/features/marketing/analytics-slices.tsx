"use client";

import { cashflow, formatMoney, moneyForecast, periodLabel, projectSummary, sum2 } from "@wedom/shared";
import { useSampleState } from "./sample-state";

const usd = (value: number) => formatMoney(Math.round(value), "USD");

/** Правая панель первого экрана: четыре цифры по всем объектам примера. */
export function AnalyticsKpis() {
  const state = useSampleState();
  const rows = projectSummary(state);
  const fund = sum2(rows.map((row) => row.fundCount));
  const sold = sum2(rows.map((row) => row.soldCount));
  const contracts = sum2(rows.map((row) => row.contractSumUsd));
  const paid = sum2(rows.map((row) => row.paidUsd));
  const debt = sum2(rows.map((row) => row.debtUsd));
  const items = [
    { label: "Продано квартир", value: `${sold} из ${fund}`, note: `${fund ? Math.round((sold / fund) * 100) : 0}% фонда` },
    { label: "Договоры", value: usd(contracts), note: "по всем объектам" },
    { label: "Получено", value: usd(paid), note: `${contracts ? Math.round((paid / contracts) * 100) : 0}% суммы договоров` },
    { label: "Ждём от покупателей", value: usd(debt), note: "остаток по договорам" },
  ];
  return (
    <div className="mkt-an-kpis">
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="font-medium text-ink">Все объекты</span>
        <span className="text-muted">на примере</span>
      </div>
      <dl>
        {items.map((item) => (
          <div key={item.label}>
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
            <p>{item.note}</p>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Поступления в кассу по месяцам: столбик на месяц. В учебных данных расходов почти нет, поэтому только приход. */
export function CashflowChart() {
  const state = useSampleState();
  const rows = cashflow(state).slice(-8);
  const top = Math.max(1, ...rows.map((row) => row.incomeUsd));
  const total = sum2(rows.map((row) => row.incomeUsd));
  return (
    <div className="mkt-an-panel">
      <div className="mkt-an-head">
        <span>Поступления в кассу · USD</span>
        <span>за {rows.length} мес. · {usd(total)}</span>
      </div>
      <ol className="mkt-an-bars" aria-label="Поступления по месяцам">
        {rows.map((row) => (
          <li key={row.month} title={`${periodLabel(row.month)}: ${usd(row.incomeUsd)}`}>
            <span className="mkt-an-pair">
              <span data-k="in" style={{ height: `${(row.incomeUsd / top) * 100}%` }} />
            </span>
            <span className="mkt-an-month">{periodLabel(row.month).split(" ")[0]}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Сводка по объектам: продано и оплачено полосками, долг цифрой. */
export function ProjectsBoard() {
  const state = useSampleState();
  const rows = projectSummary(state).filter((row) => row.fundCount > 0).slice(0, 6);
  return (
    <div className="mkt-an-panel">
      <div className="mkt-an-head">
        <span>Сводка по объектам</span>
        <span className="mkt-an-legend">
          <span>
            <i data-k="sold" aria-hidden />
            продано
          </span>
          <span>
            <i data-k="in" aria-hidden />
            оплачено
          </span>
        </span>
      </div>
      <ul className="mkt-an-rows">
        {rows.map((row) => (
          <li key={row.id}>
            <span className="truncate text-ink">{row.label}</span>
            <span className="mkt-an-meters">
              <span className="mkt-an-meter" title={`Продано ${Math.round(row.soldPercent)}%`}>
                <i data-k="sold" style={{ width: `${row.soldPercent}%` }} />
              </span>
              <span className="mkt-an-meter" title={`Оплачено ${Math.round(row.revenuePercent)}%`}>
                <i data-k="in" style={{ width: `${row.revenuePercent}%` }} />
              </span>
            </span>
            <span className="mkt-an-debt">
              {row.debtUsd > 0 ? usd(row.debtUsd) : "—"}
              <small>долг</small>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Прогноз: сколько взносов придёт в ближайшие месяцы по графикам договоров. */
export function ForecastStrip() {
  const state = useSampleState();
  const forecast = moneyForecast(state);
  const rows = forecast.rows.slice(0, 6);
  const top = Math.max(1, ...rows.map((row) => row.usd));
  return (
    <div className="mkt-an-panel">
      <div className="mkt-an-head">
        <span>Прогноз поступлений · USD</span>
        <span>{forecast.overdue.usd > 0 ? `просрочено ${usd(forecast.overdue.usd)}` : "просрочки нет"}</span>
      </div>
      <ul className="mkt-an-rows mkt-an-forecast">
        {rows.map((row) => (
          <li key={row.month}>
            <span className="text-ink">{periodLabel(row.month)}</span>
            <span className="mkt-an-meter">
              <i data-k="in" style={{ width: `${(row.usd / top) * 100}%` }} />
            </span>
            <span className="mkt-an-debt">{usd(row.usd)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
