"use client";

import { useState } from "react";
import { currentRate, formatDateTime, formatRate, type ExchangeRate } from "@wedom/shared";
import { Button, DataTable, KpiGrid, Modal, NumberField, PageHeader, type DataColumn } from "@wedom/ui";
import { parseDecimal } from "@/features/directories/parse";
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
  const [open, setOpen] = useState(false);
  const latest = currentRate(state);
  const chronological = [...state.rates].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom) || a.id.localeCompare(b.id));
  const rows = chronological
    .map((rate, index) => ({ ...rate, n: index + 1 }))
    .reverse();

  return (
    <>
      <PageHeader
        title="Курс валют"
        description="Новый курс применяется только к новым операциям."
        actions={
          <Button variant="primary" onClick={() => setOpen(true)}>
            + Курс
          </Button>
        }
      />
      <KpiGrid
        items={[
          { label: "Покупка USD→TJS", value: latest ? formatRate(latest.buyUsdToTjs) : "—" },
          { label: "Продажа TJS→USD", value: latest ? formatRate(latest.sellTjsToUsd) : "—" },
          { label: "Записей", value: String(rows.length) },
        ]}
      />
      <DataTable exportName="exchangerates" rows={rows} columns={COLUMNS} getRowId={(row) => row.id} empty="Нет курсов" />
      {open ? <RateModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function RateModal({ onClose }: { onClose: () => void }) {
  const actions = useDemoActions();
  const [buy, setBuy] = useState("");
  const [error, setError] = useState("");

  function submit() {
    const buyUsdToTjs = parseDecimal(buy);
    if (buyUsdToTjs == null || buyUsdToTjs <= 0) {
      setError("Укажите курс покупки больше нуля.");
      return;
    }
    actions.addExchangeRate(buyUsdToTjs);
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
          <Button variant="primary" onClick={submit}>
            Сохранить
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <NumberField label="Покупка USD→TJS" value={buy} onChange={(event) => setBuy(event.target.value)} autoFocus />
        {error ? <p className="text-[12px] text-[#7F1D1D]">{error}</p> : null}
      </div>
    </Modal>
  );
}
