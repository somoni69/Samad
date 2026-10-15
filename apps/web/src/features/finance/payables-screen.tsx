"use client";

import { counterpartyById, formatDate, formatMoney, payableRows, sum2 } from "@wedom/shared";
import { Button, DataTable, KpiGrid, PageHeader, type DataColumn } from "@wedom/ui";
import { useDemo } from "@/lib/use-demo";
import { downloadCsv } from "./csv";
import { Money, PhoneLinks } from "./display";
import { formatCurrencyTotals, formatCount } from "./labels";

type Payable = ReturnType<typeof payableRows>[number];

export function PayablesScreen() {
  const state = useDemo();
  const rows = payableRows(state).slice().sort((a, b) => b.date.localeCompare(a.date) || a.supplier.localeCompare(b.supplier, "ru"));
  const kpi = (["USD", "TJS"] as const)
    .filter((currency) => rows.some((row) => row.currency === currency))
    .map((currency) => ({
      label: `К оплате, ${currency}`,
      value: formatMoney(sum2(rows.filter((row) => row.currency === currency).map((row) => row.amount)), currency),
    }));

  const columns: DataColumn<Payable>[] = [
    { id: "supplier", header: "Поставщик", sortValue: (row) => row.supplier, cell: (row) => row.supplier || "—" },
    { id: "project", header: "Объект", sortValue: (row) => row.projectName, cell: (row) => row.projectName || "—" },
    {
      id: "date",
      header: "Дата",
      width: "104px",
      sortValue: (row) => row.date,
      cell: (row) => <span className="num whitespace-nowrap">{formatDate(row.date)}</span>,
    },
    {
      id: "doc",
      header: "№ документа",
      sortValue: (row) => row.supplierDoc,
      cell: (row) => (
        <span className="whitespace-nowrap" title={row.number}>
          {row.number} · {row.supplierDoc}
        </span>
      ),
    },
    { id: "currency", header: "Валюта", width: "72px", sortValue: (row) => row.currency, cell: (row) => row.currency },
    {
      id: "amount",
      header: "Сумма",
      numeric: true,
      sortValue: (row) => row.amount,
      footer: (items) => formatCurrencyTotals(items.map((row) => ({ currency: row.currency, amount: row.amount }))),
      cell: (row) => <Money value={row.amount} currency={row.currency} />,
    },
    {
      id: "phone",
      header: "Телефон",
      width: "240px",
      sortValue: (row) => counterpartyById(state, row.counterpartyId)?.phone ?? "",
      cell: (row) => <PhoneLinks phone={counterpartyById(state, row.counterpartyId)?.phone ?? ""} />,
    },
  ];

  function exportCsv() {
    downloadCsv("кредиторка.csv", [
      ["Поставщик", "Объект", "Дата", "№ накладной", "Документ поставщика", "Валюта", "Сумма", "Телефон"],
      ...rows.map((row) => [
        row.supplier,
        row.projectName,
        formatDate(row.date),
        row.number,
        row.supplierDoc,
        row.currency,
        formatMoney(row.amount, row.currency),
        counterpartyById(state, row.counterpartyId)?.phone ?? "",
      ]),
    ]);
  }

  return (
    <>
      <PageHeader
        title="Кредиторка"
        description="Накладные поставщиков со способом расчёта «долг»."
        actions={<Button onClick={exportCsv}>CSV</Button>}
      />
      {rows.length > 0 ? (
        <KpiGrid items={[...kpi, { label: "Накладных", value: formatCount(rows.length) }]} />
      ) : null}
      <DataTable rows={rows} columns={columns} getRowId={(row) => row.id} empty="Нет долгов поставщикам" />
    </>
  );
}
