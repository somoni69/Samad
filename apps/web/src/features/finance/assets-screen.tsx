"use client";

import { formatMoney, sub2, sum2, type Asset } from "@wedom/shared";
import { Button, DataTable, PageHeader, type DataColumn } from "@wedom/ui";
import { useDemo } from "@/lib/use-demo";
import { downloadCsv } from "./csv";
import { Money } from "./display";
import { dash } from "./labels";
import { employeeLabel, projectLabel } from "./lookup";

interface AssetLine extends Asset {
  residual: number;
}

export function AssetsScreen() {
  const state = useDemo();
  const rows: AssetLine[] = state.assets
    .map((asset) => ({ ...asset, residual: sub2(asset.bookValueTjs, asset.depreciationTjs) }))
    .sort((a, b) => a.inventoryNo.localeCompare(b.inventoryNo, "ru", { numeric: true }));

  const columns: DataColumn<AssetLine>[] = [
    { id: "name", header: "Наименование", sortValue: (row) => row.name, cell: (row) => row.name },
    {
      id: "inventory",
      header: "Инв. номер",
      width: "110px",
      sortValue: (row) => row.inventoryNo,
      cell: (row) => <span className="num">{row.inventoryNo}</span>,
    },
    {
      id: "mol",
      header: "МОЛ",
      sortValue: (row) => employeeLabel(state, row.molId),
      cell: (row) => dash(employeeLabel(state, row.molId)),
    },
    { id: "location", header: "Место", sortValue: (row) => row.location, cell: (row) => row.location },
    {
      id: "project",
      header: "Объект",
      sortValue: (row) => projectLabel(state, row.projectId),
      cell: (row) => dash(projectLabel(state, row.projectId)),
    },
    {
      id: "book",
      header: "Баланс",
      numeric: true,
      sortValue: (row) => row.bookValueTjs,
      footer: (items) => formatMoney(sum2(items.map((row) => row.bookValueTjs)), "TJS"),
      cell: (row) => <Money value={row.bookValueTjs} currency="TJS" />,
    },
    {
      id: "depreciation",
      header: "Износ",
      numeric: true,
      sortValue: (row) => row.depreciationTjs,
      footer: (items) => formatMoney(sum2(items.map((row) => row.depreciationTjs)), "TJS"),
      cell: (row) => <Money value={row.depreciationTjs} currency="TJS" />,
    },
    {
      id: "residual",
      header: "Остаток",
      numeric: true,
      sortValue: (row) => row.residual,
      footer: (items) => formatMoney(sum2(items.map((row) => row.residual)), "TJS"),
      cell: (row) => <Money value={row.residual} currency="TJS" />,
    },
  ];

  function exportCsv() {
    downloadCsv("имущество.csv", [
      ["Наименование", "Инв. номер", "МОЛ", "Место", "Объект", "Баланс", "Износ", "Остаток"],
      ...rows.map((row) => [
        row.name,
        row.inventoryNo,
        employeeLabel(state, row.molId),
        row.location,
        projectLabel(state, row.projectId),
        formatMoney(row.bookValueTjs, "TJS"),
        formatMoney(row.depreciationTjs, "TJS"),
        formatMoney(row.residual, "TJS"),
      ]),
    ]);
  }

  return (
    <>
      <PageHeader
        title="Имущество"
        description="Карточки основных средств. Остаток — балансовая стоимость минус износ, в сомони."
        actions={<Button onClick={exportCsv}>CSV</Button>}
      />
      <DataTable rows={rows} columns={columns} getRowId={(row) => row.id} empty="Нет имущества" />
    </>
  );
}
