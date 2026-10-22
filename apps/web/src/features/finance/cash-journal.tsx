"use client";

import { useMemo, useState } from "react";
import {
  accountById,
  formatDate,
  formatMoney,
  sum2,
  type CashTransaction,
  type CashType,
} from "@wedom/shared";
import { Badge, Button, DataTable, FilterBar, Modal, PageHeader, PeriodFilter, SelectField, Tabs, TextField, type DataColumn } from "@wedom/ui";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { useDataMode } from "@/lib/data-mode";
import { formatStatAmount, formatStatInt, usePublishHeaderStats } from "@/lib/header-stats";
import { useCan } from "@/lib/permissions";
import { downloadCsv } from "./csv";
import { Money } from "./display";
import { formatCurrencyTotals } from "./labels";
import { accountLabel, categoryLabel, projectLabel } from "./lookup";

const TAB_LABEL: Record<string, string> = { posted: "активные", liquidated: "ликвидированные", all: "все" };

export function CashJournal({
  kind,
  title,
  description,
}: {
  kind: Extract<CashType, "income" | "expense">;
  title: string;
  description: string;
}) {
  const state = useDemo();
  const actions = useDemoActions();
  const live = useDataMode() === "live";
  const can = useCan(kind === "income" ? "receipts" : "expenses");
  const cashCan = useCan("cashbox");
  const [projectId, setProjectId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [tab, setTab] = useState("posted");
  const [range, setRange] = useState({ from: "", to: "" });
  const [liquidateId, setLiquidateId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [liquidateError, setLiquidateError] = useState("");
  const [saving, setSaving] = useState(false);
  const categories = state.categories.filter((category) => category.kind === kind);
  const target = state.cashTx.find((tx) => tx.id === liquidateId);

  const filtered = useMemo(() => {
    return state.cashTx
      .filter((tx) => tx.type === kind)
      .filter((tx) => (projectId ? tx.projectId === projectId : true))
      .filter((tx) => (categoryId ? tx.categoryId === categoryId : true))
      .filter((tx) => (!range.from || tx.txDate.slice(0, 10) >= range.from) && (!range.to || tx.txDate.slice(0, 10) <= range.to))
      .sort((a, b) => b.txDate.localeCompare(a.txDate) || b.number.localeCompare(a.number));
  }, [state.cashTx, kind, projectId, categoryId, range]);

  const posted = filtered.filter((tx) => tx.status === "posted");
  const liquidated = filtered.filter((tx) => tx.status === "liquidated");
  const exported = tab === "posted" ? posted : tab === "liquidated" ? liquidated : filtered;
  // The header always shows the money the journal actually moved; liquidated orders count nowhere, in any tab.
  const exportedUsd = sum2(posted.map((tx) => tx.amountUsd));
  const exportedTjs = sum2(posted.map((tx) => tx.amountTjs));

  usePublishHeaderStats(
    [
      { label: "Кол-во", value: formatStatInt(exported.length) },
      { label: "USD", value: formatStatAmount(exportedUsd), tone: "success" },
      { label: "TJS", value: formatStatAmount(exportedTjs), tone: "info" },
    ],
    kind === "income" ? "receipts" : "expenses",
  );

  function closeLiquidation() {
    setLiquidateId(null);
    setReason("");
    setLiquidateError("");
  }

  async function submitLiquidation() {
    if (!liquidateId || saving) return;
    if (!reason.trim()) {
      setLiquidateError("Укажите причину ликвидации");
      return;
    }
    setSaving(true);
    const result = await actions.liquidateCash(liquidateId, reason.trim());
    setSaving(false);
    if (!result.ok) {
      setLiquidateError(result.reason);
      return;
    }
    closeLiquidation();
  }

  const actionColumn: DataColumn<CashTransaction> = {
    id: "action",
    header: "Ликвидация",
    width: "150px",
    cell: (row) =>
      row.status === "posted" ? (
        <Button
          variant="danger"
          className="h-7 px-2"
          onClick={() => {
            setLiquidateId(row.id);
            setReason("");
            setLiquidateError("");
          }}
        >
          Ликвидировать
        </Button>
      ) : (
        "—"
      ),
  };

  const columns: DataColumn<CashTransaction>[] = [
    { id: "number", header: kind === "income" ? "№ ПКО" : "№ РКО", width: "96px", sortValue: (row) => row.number, cell: (row) => <span className="num">{row.number}</span> },
    {
      id: "date",
      header: "Дата",
      width: "148px",
      sortValue: (row) => row.txDate,
      cell: (row) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <span className="num">{formatDate(row.txDate)}</span>
          {row.status === "liquidated" ? (
            <span title={row.liquidationReason ?? undefined}>
              <Badge tone="overdue">Ликвидирован</Badge>
            </span>
          ) : null}
        </span>
      ),
    },
    {
      id: "account",
      header: "Счёт",
      sortValue: (row) => accountLabel(state, row.accountId),
      cell: (row) => accountLabel(state, row.accountId) || "—",
    },
    {
      id: "project",
      header: "Объект",
      sortValue: (row) => projectLabel(state, row.projectId),
      cell: (row) => projectLabel(state, row.projectId) || "—",
    },
    {
      id: "category",
      header: "Статья",
      sortValue: (row) => categoryLabel(state, row.categoryId),
      cell: (row) => categoryLabel(state, row.categoryId) || "—",
    },
    {
      id: "amount",
      header: "Сумма",
      numeric: true,
      sortValue: (row) => row.amount,
      footer: (rows) => formatCurrencyTotals(rows.map((row) => ({ currency: row.currency, amount: row.amount }))),
      cell: (row) => <Money value={row.amount} currency={row.currency} />,
    },
    {
      id: "currency",
      header: "Валюта",
      width: "72px",
      sortValue: (row) => row.currency,
      cell: (row) => row.currency,
    },
    {
      id: "usd",
      header: "USD",
      numeric: true,
      sortValue: (row) => row.amountUsd,
      footer: (rows) => formatMoney(sum2(rows.map((row) => row.amountUsd)), "USD"),
      cell: (row) => <Money value={row.amountUsd} currency="USD" />,
    },
    {
      id: "tjs",
      header: "TJS",
      numeric: true,
      sortValue: (row) => row.amountTjs,
      footer: (rows) => formatMoney(sum2(rows.map((row) => row.amountTjs)), "TJS"),
      cell: (row) => <Money value={row.amountTjs} currency="TJS" />,
    },
    {
      id: "purpose",
      header: "Назначение",
      sortValue: (row) => row.purpose,
      cell: (row) => (
        <span className="block max-w-[280px] truncate" title={row.purpose}>
          {row.purpose || "—"}
        </span>
      ),
    },
    ...(live && cashCan.liquidate ? [actionColumn] : []),
  ];

  function exportCsv() {
    // The file must contain what the screen shows: the active tab, not every order of the period.
    downloadCsv(`${kind === "income" ? "приходы" : "расходы"}-${TAB_LABEL[tab]}.csv`, [
      ["Дата", "Номер", "Статус", "Счёт", "Объект", "Статья", "Сумма", "Валюта", "USD", "TJS", "Назначение", "Причина"],
      ...exported.map((tx) => {
        const account = accountById(state, tx.accountId);
        return [
          formatDate(tx.txDate),
          tx.number,
          tx.status === "liquidated" ? "Ликвидирован" : "Проведён",
          account?.name ?? "",
          projectLabel(state, tx.projectId),
          categoryLabel(state, tx.categoryId),
          formatMoney(tx.amount, tx.currency),
          tx.currency,
          formatMoney(tx.amountUsd, "USD"),
          formatMoney(tx.amountTjs, "TJS"),
          tx.purpose,
          tx.liquidationReason ?? "",
        ];
      }),
    ]);
  }

  return (
    <>
      <PageHeader title={title} description={description} actions={can.export ? <Button onClick={exportCsv}>CSV</Button> : null} />
      <FilterBar>
        <SelectField label="Объект" className="w-56" value={projectId} onChange={(event) => setProjectId(event.currentTarget.value)}>
          <option value="">Все объекты</option>
          {state.projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Статья" className="w-56" value={categoryId} onChange={(event) => setCategoryId(event.currentTarget.value)}>
          <option value="">Все статьи</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </SelectField>
        <PeriodFilter today={state.today} from={range.from} to={range.to} onChange={setRange} />
      </FilterBar>
      <Tabs
        tabs={[
          { id: "posted", label: "Активные", count: posted.length },
          { id: "liquidated", label: "Ликвидированные", count: liquidated.length },
          { id: "all", label: "Все", count: filtered.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab !== "posted" ? (
        <p className="mb-2 text-[12px] text-secondary">
          {tab === "liquidated" ? "Эти ордера не входят в итог проведённых." : "В суммах сверху учтены только проведённые ордера, ликвидированные — нет."}
        </p>
      ) : null}
      <DataTable
        rows={exported}
        columns={columns}
        getRowId={(row) => row.id}
        empty={tab === "liquidated" ? "Нет ликвидированных" : kind === "income" ? "Нет проведённых приходов" : "Нет проведённых расходов"}
      />

      <Modal
        open={Boolean(target)}
        title={target ? `Ликвидировать ${target.number}` : "Ликвидация"}
        onClose={closeLiquidation}
        footer={
          <>
            <Button onClick={closeLiquidation} disabled={saving}>
              Отмена
            </Button>
            <Button variant="danger" onClick={() => void submitLiquidation()} disabled={saving}>
              {saving ? "Ликвидирую…" : "Ликвидировать"}
            </Button>
          </>
        }
      >
        {target ? (
          <div className="flex flex-col gap-3">
            <div className="text-[13px] text-secondary">
              <div>
                {formatDate(target.txDate)} · {accountLabel(state, target.accountId)}
              </div>
              <div className="mt-1 text-ink">
                <Money value={target.amount} currency={target.currency} />
              </div>
              <div className="mt-1">{target.purpose}</div>
            </div>
            <TextField label="Причина" value={reason} onChange={(event) => setReason(event.currentTarget.value)} autoFocus />
            <p className="text-[12px] leading-5 text-secondary">
              Ликвидация возвращает сумму на счёт и оставляет ордер в журнале. Ордер, созданный документом, сторнируется вместе с ним.
            </p>
            {liquidateError ? (
              <p className="border border-bad bg-bad-bg px-2 py-1.5 text-[13px] text-bad-ink" style={{ borderRadius: 2 }} role="alert">
                {liquidateError}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
