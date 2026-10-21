"use client";

import { useState } from "react";
import { currentRate, formatDateTime, formatRate, type ExchangeRate } from "@wedom/shared";
import { Button, DataTable, FilterBar, KpiGrid, Modal, NumberField, PageHeader, PeriodFilter, Tabs, type DataColumn } from "@wedom/ui";
import { parseDecimal } from "@/features/directories/parse";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";

type RateRow = ExchangeRate & { n: number };

const COLUMNS: DataColumn<RateRow>[] = [
  {
    id: "n",
    header: "№",
    numeric: true,
    width: "64px",
    sortValue: (row) => row.n,
    cell: (row) => row.n,
  },
  {
    id: "at",
    header: "Дата и время",
    numeric: true,
    width: "168px",
    sortValue: (row) => row.effectiveFrom,
    cell: (row) => formatDateTime(row.effectiveFrom),
  },
  {
    id: "buy",
    header: "Покупка USD→TJS",
    numeric: true,
    sortValue: (row) => row.buyUsdToTjs,
    cell: (row) => formatRate(row.buyUsdToTjs),
  },
  {
    id: "sell",
    header: "Продажа TJS→USD",
    numeric: true,
    sortValue: (row) => row.sellTjsToUsd,
    cell: (row) => formatRate(row.sellTjsToUsd),
  },
  {
    id: "author",
    header: "Создал",
    sortValue: (row) => row.createdBy,
    cell: (row) => row.createdBy,
  },
];

export default function ExchangeRatesPage() {
  const state = useDemo();
  const can = useCan("exchangerates");
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("all");
  const [range, setRange] = useState({ from: "", to: "" });
  const latest = currentRate(state);
  const chronological = [...state.rates].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom) || a.id.localeCompare(b.id));
  const numbered = chronological
    .map((rate, index) => ({ ...rate, n: index + 1 }))
    .reverse();
  const inPeriod = numbered.filter((row) => (!range.from || row.effectiveFrom.slice(0, 10) >= range.from) && (!range.to || row.effectiveFrom.slice(0, 10) <= range.to));
  const rows = inPeriod.filter((row) => tab === "all" || (tab === "current") === (row.id === latest?.id));

  return (
    <>
      <PageHeader
        title="Курс валют"
        description="Новый курс применяется только к новым операциям."
        actions={
          can.create ? (
            <Button variant="primary" onClick={() => setOpen(true)}>
              + Курс
            </Button>
          ) : null
        }
      />
      <KpiGrid
        items={[
          { label: "Покупка USD→TJS", value: latest ? formatRate(latest.buyUsdToTjs) : "—" },
          { label: "Продажа TJS→USD", value: latest ? formatRate(latest.sellTjsToUsd) : "—" },
          { label: "Записей", value: String(numbered.length) },
        ]}
      />
      <Tabs
        tabs={[
          { id: "all", label: "Все", count: inPeriod.length },
          { id: "current", label: "Действующий", count: inPeriod.filter((row) => row.id === latest?.id).length },
          { id: "archive", label: "Архив", count: inPeriod.filter((row) => row.id !== latest?.id).length },
        ]}
        value={tab}
        onChange={setTab}
      />
      <FilterBar>
        <PeriodFilter today={state.today} from={range.from} to={range.to} onChange={setRange} />
      </FilterBar>
      <DataTable exportName={can.export ? "exchangerates" : undefined} rows={rows} columns={COLUMNS} getRowId={(row) => row.id} empty="Нет курсов" />
      {open ? <RateModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function RateModal({ onClose }: { onClose: () => void }) {
  const actions = useDemoActions();
  const [buy, setBuy] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (saving) return;
    const buyUsdToTjs = parseDecimal(buy);
    if (buyUsdToTjs == null || buyUsdToTjs <= 0) {
      setError("Укажите курс покупки больше нуля.");
      return;
    }
    setSaving(true);
    const result = await actions.addExchangeRate(buyUsdToTjs);
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    onClose();
  }

  return (
    <Modal
      open
      title="Новый курс"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" disabled={saving} onClick={submit}>
            {saving ? "Сохраняю…" : "Сохранить"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <NumberField label="Покупка USD→TJS" value={buy} onChange={(event) => setBuy(event.target.value)} autoFocus />
        {error ? <p className="text-[12px] text-bad-ink" role="alert">{error}</p> : null}
      </div>
    </Modal>
  );
}
