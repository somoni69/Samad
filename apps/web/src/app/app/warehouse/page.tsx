"use client";

import { useMemo, useState } from "react";
import { add2, formatMoney, formatQty, mul2, projectById, stockValue, toCsv } from "@wedom/shared";
import { Button, DataTable, FilterBar, PageHeader, TextField, type DataColumn } from "@wedom/ui";
import { useDemo } from "@/lib/use-demo";
import { formatStatAmount, formatStatInt, usePublishHeaderStats } from "@/lib/header-stats";

interface StockRow {
  id: string;
  projectName: string;
  material: string;
  unit: string;
  quantity: number;
  avgPriceUsd: number;
  avgPriceTjs: number;
  sumUsd: number;
  sumTjs: number;
}

function downloadCsv(filename: string, rows: string[][]) {
  const blob = new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function WarehousePage() {
  const state = useDemo();
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return state.stocks
      .map((row) => ({
        id: row.id,
        projectName: projectById(state, row.projectId)?.name ?? "—",
        material: row.material,
        unit: row.unit,
        quantity: row.quantity,
        avgPriceUsd: row.avgPriceUsd,
        avgPriceTjs: row.avgPriceTjs,
        sumUsd: mul2(row.quantity, row.avgPriceUsd),
        sumTjs: mul2(row.quantity, row.avgPriceTjs),
      }))
      .filter((row) => !needle || row.material.toLowerCase().includes(needle) || row.projectName.toLowerCase().includes(needle));
  }, [query, state]);

  const totals = useMemo(() => {
    if (!query.trim()) return stockValue(state);
    return {
      usd: rows.reduce((acc, row) => add2(acc, row.sumUsd), 0),
      tjs: rows.reduce((acc, row) => add2(acc, row.sumTjs), 0),
    };
  }, [query, rows, state]);

  usePublishHeaderStats(
    [
      { label: "Позиций", value: formatStatInt(rows.length) },
      { label: "Общая ст-ть, USD", value: formatStatAmount(totals.usd), tone: "success" },
      { label: "Общая ст-ть, TJS", value: formatStatAmount(totals.tjs), tone: "info" },
    ],
    "warehouse",
  );

  const columns = useMemo<DataColumn<StockRow>[]>(
    () => [
      {
        id: "project",
        header: "ЖК",
        cell: (row) => row.projectName,
        sortValue: (row) => row.projectName,
        footer: () => "Итого",
      },
      {
        id: "material",
        header: "Материал",
        cell: (row) => row.material,
        sortValue: (row) => row.material,
      },
      {
        id: "unit",
        header: "Ед.",
        cell: (row) => row.unit,
        sortValue: (row) => row.unit,
        width: "72px",
      },
      {
        id: "qty",
        header: "Кол-во",
        numeric: true,
        cell: (row) => <span className="num">{formatQty(row.quantity)}</span>,
        sortValue: (row) => row.quantity,
      },
      {
        id: "priceUsd",
        header: "Сред. цена USD",
        numeric: true,
        cell: (row) => <span className="num whitespace-nowrap">{formatMoney(row.avgPriceUsd, "USD")}</span>,
        sortValue: (row) => row.avgPriceUsd,
      },
      {
        id: "sumUsd",
        header: "Сумма USD",
        numeric: true,
        cell: (row) => <span className="num whitespace-nowrap">{formatMoney(row.sumUsd, "USD")}</span>,
        sortValue: (row) => row.sumUsd,
        footer: () => <span className="num whitespace-nowrap">{formatMoney(totals.usd, "USD")}</span>,
      },
      {
        id: "priceTjs",
        header: "Сред. цена TJS",
        numeric: true,
        cell: (row) => <span className="num whitespace-nowrap">{formatMoney(row.avgPriceTjs, "TJS")}</span>,
        sortValue: (row) => row.avgPriceTjs,
      },
      {
        id: "sumTjs",
        header: "Сумма TJS",
        numeric: true,
        cell: (row) => <span className="num whitespace-nowrap">{formatMoney(row.sumTjs, "TJS")}</span>,
        sortValue: (row) => row.sumTjs,
        footer: () => <span className="num whitespace-nowrap">{formatMoney(totals.tjs, "TJS")}</span>,
      },
    ],
    [totals.tjs, totals.usd],
  );

  function exportCsv() {
    const header = ["ЖК", "Материал", "Ед.", "Кол-во", "Сред. цена USD", "Сумма USD", "Сред. цена TJS", "Сумма TJS"];
    const body = rows.map((row) => [
      row.projectName,
      row.material,
      row.unit,
      formatQty(row.quantity),
      formatMoney(row.avgPriceUsd, "USD"),
      formatMoney(row.sumUsd, "USD"),
      formatMoney(row.avgPriceTjs, "TJS"),
      formatMoney(row.sumTjs, "TJS"),
    ]);
    body.push(["Итого", "", "", "", "", formatMoney(totals.usd, "USD"), "", formatMoney(totals.tjs, "TJS")]);
    downloadCsv("sklad.csv", [header, ...body]);
  }

  return (
    <>
      <PageHeader
        title="Склад"
        description="Остатки по объектам. Сумма считается как количество на среднюю цену."
        actions={
          <Button variant="secondary" onClick={exportCsv}>
            CSV
          </Button>
        }
      />
      <FilterBar>
        <TextField label="Поиск" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Материал или ЖК" className="w-72" autoComplete="off" />
      </FilterBar>
      <DataTable search={false} rows={rows} columns={columns} getRowId={(row) => row.id} empty="Нет остатков" />
    </>
  );
}
