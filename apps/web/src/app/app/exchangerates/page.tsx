"use client";

import { useState } from "react";
import { currentRate, formatDateTime, formatRate, type ExchangeRate } from "@wedom/shared";
import { Button, DataTable, FilterBar, KpiGrid, Modal, NumberField, PageHeader, PeriodFilter, Tabs, type DataColumn } from "@wedom/ui";
import { parseDecimal } from "@/features/directories/parse";
import { apiDelete, apiPatch, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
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
  const live = useDataMode() === "live";
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ExchangeRate | null>(null);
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
        description={
          live && can.edit
            ? "Новый курс применяется только к новым операциям. Клик по строке открывает запись для правки."
            : "Новый курс применяется только к новым операциям."
        }
        actions={
          can.create ? (
            <Button variant="primary" onClick={() => setCreating(true)}>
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
      <DataTable
        exportName={can.export ? "exchangerates" : undefined}
        rows={rows}
        columns={COLUMNS}
        getRowId={(row) => row.id}
        empty="Нет курсов"
        onRowClick={live && can.edit ? (row) => setEditing(row) : undefined}
      />
      {creating || editing ? (
        <RateModal
          key={editing?.id ?? "new"}
          rate={editing}
          isCurrent={editing !== null && editing.id === latest?.id}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
        />
      ) : null}
    </>
  );
}

function RateModal({ rate, isCurrent, onClose }: { rate: ExchangeRate | null; isCurrent: boolean; onClose: () => void }) {
  const actions = useDemoActions();
  const [buy, setBuy] = useState(rate ? String(rate.buyUsdToTjs) : "");
  const [sell, setSell] = useState(rate ? String(rate.sellTjsToUsd) : "");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  // The office default: selling somoni at the mirror of its own buy quote, i.e. without a spread.
  const buyValue = parseDecimal(buy);
  const mirror = buyValue && buyValue > 0 ? Math.round((10000 / buyValue)) / 10000 : 0;

  function close() {
    setError("");
    onClose();
  }

  async function submit() {
    if (saving || deleting) return;
    const buyUsdToTjs = parseDecimal(buy);
    if (buyUsdToTjs == null || buyUsdToTjs <= 0) {
      setError("Укажите курс покупки больше нуля.");
      return;
    }
    const sellTjsToUsd = sell.trim() === "" ? null : parseDecimal(sell);
    if (sell.trim() !== "" && (sellTjsToUsd == null || sellTjsToUsd <= 0)) {
      setError("Курс продажи должен быть больше нуля или остаться пустым.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (rate) {
        await apiPatch(`/cash/rates/${encodeURIComponent(rate.id)}`, { buyUsdToTjs, ...(sellTjsToUsd !== null ? { sellTjsToUsd } : {}) });
        await refreshDomains(["cash"]);
      } else {
        const result = await actions.addExchangeRate(buyUsdToTjs, sellTjsToUsd ?? undefined);
        if (!result.ok) {
          setError(result.reason);
          setSaving(false);
          return;
        }
      }
      onClose();
    } catch (reason) {
      setError(reasonOf(reason));
      setSaving(false);
    }
  }

  async function remove() {
    if (!rate) return;
    setDeleting(true);
    setError("");
    try {
      await apiDelete(`/cash/rates/${encodeURIComponent(rate.id)}`);
      await refreshDomains(["cash"]);
      onClose();
    } catch (reason) {
      setError(reasonOf(reason));
      setConfirmDelete(false);
      setDeleting(false);
    }
  }

  return (
    <Modal
      open
      title={rate ? "Курс" : "Новый курс"}
      onClose={close}
      footer={
        rate && confirmDelete ? (
          <>
            <span className="mr-auto text-[12px] text-bad-ink">Запись курса будет удалена без возможности восстановления.</span>
            <Button onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="danger" onClick={remove} disabled={deleting}>
              {deleting ? "Удаляю…" : "Удалить безвозвратно"}
            </Button>
          </>
        ) : (
          <>
            {rate ? (
              <span className="mr-auto">
                <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={saving || isCurrent}>
                  Удалить курс
                </Button>
              </span>
            ) : null}
            <Button onClick={close} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="primary" disabled={saving || deleting} onClick={submit}>
              {saving ? "Сохраняю…" : "Сохранить"}
            </Button>
          </>
        )
      }
    >
      <div className="grid gap-3">
        <NumberField label="Покупка USD→TJS" value={buy} onChange={(event) => setBuy(event.target.value)} autoFocus />
        <NumberField
          label="Продажа TJS→USD"
          value={sell}
          onChange={(event) => setSell(event.target.value)}
          hint={mirror > 0 ? `пусто — автоматическое зеркало покупки ${formatRate(mirror)}` : undefined}
        />
        <p className="text-[12px] leading-5 text-secondary">
          По покупке считаются приход долларов в сомони и весь учёт, по продаже — обмен сомони на доллары в кассе.
        </p>
        {rate ? (
          <p className="text-[12px] leading-5 text-secondary">
            Внесён <span className="num">{formatDateTime(rate.effectiveFrom)}</span>, продажа: <span className="num">{formatRate(rate.sellTjsToUsd)}</span>.{" "}
            {isCurrent
              ? "Это действующий курс: удалить его нельзя — измените значение или внесите новый."
              : "Документы хранят свой курс, поэтому архивную запись можно удалить."}
          </p>
        ) : null}
        {error ? <p className="text-[12px] text-bad-ink" role="alert">{error}</p> : null}
      </div>
    </Modal>
  );
}
