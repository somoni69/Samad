"use client";

import { useId, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { formatMoney, PACKAGES, type AppState, type PackageId } from "@wedom/shared";
import { slotOf, towersOf } from "./elevation";

/** Что входит в пакет — три строки, и куда вести за подробностями. */
const DETAILS: Record<PackageId, { lead: string; points: string[]; href: string }> = {
  sales: {
    lead: "От брони до последнего взноса покупателя.",
    points: ["Шахматка и бронь квартир", "Договор с графиком платежей", "Кабинет покупателя"],
    href: "/chessboard",
  },
  warehouse: {
    lead: "Сколько материала на каждом объекте и куда он ушёл.",
    points: ["Остатки по объектам", "Заявки прорабов на склад", "Накладные поставщиков"],
    href: "/developer",
  },
  construction: {
    lead: "Видно, какой блок отстаёт и на сколько дней.",
    points: ["График работ по блокам", "Сроки и отставание", "Задачи бригадам"],
    href: "/developer",
  },
  finance: {
    lead: "Касса в двух валютах и долги — без тетрадей.",
    points: ["Касса в TJS и USD", "Ведомость и долги", "Квартплата сданного дома"],
    href: "/installments",
  },
};

function Chevron() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

/**
 * Пакеты вкладками: слева список из четырёх, справа описание и маленький экран пакета на учебных данных.
 * Стрелки ←/→ (↑/↓) переключают вкладки, как в обычном tablist.
 */
export function PackageTabs({ state }: { state: AppState }) {
  const [active, setActive] = useState<PackageId>("sales");
  const uid = useId();
  const index = PACKAGES.findIndex((item) => item.id === active);
  const pkg = PACKAGES[index];
  const detail = DETAILS[active];

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = PACKAGES[(index + step + PACKAGES.length) % PACKAGES.length];
    setActive(next.id);
    document.getElementById(`${uid}-tab-${next.id}`)?.focus();
  };

  return (
    <div className="mkt-pkgs">
      <div role="tablist" aria-label="Пакеты" aria-orientation="vertical" className="mkt-pkgs-list" onKeyDown={onKey}>
        {PACKAGES.map((item, n) => (
          <button
            key={item.id}
            id={`${uid}-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={item.id === active}
            aria-controls={`${uid}-panel`}
            tabIndex={item.id === active ? 0 : -1}
            onClick={() => setActive(item.id)}
          >
            <span className="num">0{n + 1}</span>
            {item.title}
          </button>
        ))}
      </div>
      <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${active}`} className="mkt-pkgs-panel">
        <div className="mkt-pkgs-text">
          <h3>{pkg.title}</h3>
          <p>{detail.lead}</p>
          <ul>
            {detail.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
          <Link href={detail.href} className="mkt-btn mkt-btn-quiet mkt-btn-sm mt-auto self-start">
            Подробнее <Chevron />
          </Link>
        </div>
        <div className="mkt-pkgs-screen" aria-hidden>
          {active === "sales" ? <SalesScreen state={state} /> : null}
          {active === "warehouse" ? <WarehouseScreen state={state} /> : null}
          {active === "construction" ? <ConstructionScreen state={state} /> : null}
          {active === "finance" ? <FinanceScreen state={state} /> : null}
        </div>
      </div>
    </div>
  );
}

function ScreenHead({ title, note }: { title: string; note: string }) {
  return (
    <div className="mkt-screen-head">
      <span>{title}</span>
      <span>{note}</span>
    </div>
  );
}

/** Один блок квартирами: этажи сверху вниз, цвет — статус. */
function SalesScreen({ state }: { state: AppState }) {
  const tower = towersOf(state, ["blk-sample"])[0];
  if (!tower) return null;
  const cols = tower.entrances.length * tower.per;
  const cells: (string | null)[] = Array.from({ length: tower.floors * cols }, () => null);
  for (const unit of tower.units) {
    const col = tower.entrances.indexOf(unit.entrance) * tower.per + slotOf(unit, tower.per, 0);
    cells[(tower.floors - unit.floor) * cols + col] = unit.status;
  }
  return (
    <>
      <ScreenHead title={`Шахматка · ${tower.block}`} note={`продано ${tower.sold} из ${tower.units.length}`} />
      <div className="mkt-screen-chess" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 2.25rem))` }}>
        {cells.map((status, i) => (
          <i key={i} data-s={status ?? "none"} />
        ))}
      </div>
    </>
  );
}

function WarehouseScreen({ state }: { state: AppState }) {
  const rows = [...state.stocks].sort((a, b) => b.quantity * b.avgPriceTjs - a.quantity * a.avgPriceTjs).slice(0, 6);
  const top = Math.max(1, ...rows.map((row) => row.quantity * row.avgPriceTjs));
  return (
    <>
      <ScreenHead title="Склад · остатки" note="по стоимости" />
      <ul className="mkt-screen-rows">
        {rows.map((row) => (
          <li key={row.id}>
            <span className="truncate">{row.material}</span>
            <span className="mkt-screen-meter">
              <i style={{ width: `${((row.quantity * row.avgPriceTjs) / top) * 100}%` }} />
            </span>
            <span className="num">
              {row.quantity.toLocaleString("ru-RU")} {row.unit}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function ConstructionScreen({ state }: { state: AppState }) {
  const rows = state.construction.slice(0, 6);
  return (
    <>
      <ScreenHead title="Стройка · этапы" note="готовность" />
      <ul className="mkt-screen-rows">
        {rows.map((row) => {
          const block = state.blocks.find((item) => item.id === row.blockId);
          return (
            <li key={row.id} data-late={row.delayDays > 0 || undefined}>
              <span className="truncate">
                {block?.name ?? ""} · {row.stageName}
              </span>
              <span className="mkt-screen-meter">
                <i style={{ width: `${Math.max(2, row.progressPct)}%` }} />
              </span>
              <span className="num">{row.delayDays > 0 ? `+${row.delayDays} дн.` : `${row.progressPct}%`}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function FinanceScreen({ state }: { state: AppState }) {
  const rows = state.accounts.slice(0, 6);
  return (
    <>
      <ScreenHead title="Касса · счета" note="остаток" />
      <ul className="mkt-screen-rows mkt-screen-cash">
        {rows.map((row) => (
          <li key={row.id}>
            <span className="truncate">{row.name}</span>
            <span className="mkt-screen-cur">{row.currency}</span>
            <span className="num">{formatMoney(row.balance, row.currency)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
