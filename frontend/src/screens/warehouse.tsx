"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { formatMoney, formatQty, mul2, projectById, stockValue, toCsv, type AppState } from "@wedom/shared";
import { Alert, Button, DataTable, Modal, NumberField, PageHeader, SelectField, TextField, focusFirstInvalid, type DataColumn } from "@wedom/ui";
import { useCan } from "@/lib/permissions";
import { useFindTerm } from "@/lib/find-param";
import { useAppState, useActions } from "@/lib/app-state";

type Stock = AppState["stocks"][number];
type StockField = "projectId" | "material" | "unit" | "quantity" | "priceUsd" | "priceTjs";

function parseAmount(value: string) {
  const text = value.trim().replace(/\s/g, "").replace(",", ".");
  if (!text) return Number.NaN;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

interface StockRow {
  id: string;
  projectId: string;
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
  const state = useAppState();
  const can = useCan("warehouse");
  const [query, setQuery] = useState("");
  // A Ctrl+K jump brings its term into the screen's own search field.
  const findTerm = useFindTerm();
  useEffect(() => {
    if (findTerm) setQuery(findTerm);
  }, [findTerm]);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Stock | null>(null);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return state.stocks
      .map((row) => ({
        id: row.id,
        projectId: row.projectId,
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
      usd: rows.reduce((acc, row) => acc + row.sumUsd, 0),
      tjs: rows.reduce((acc, row) => acc + row.sumTjs, 0),
    };
  }, [query, rows, state]);


  const columns = useMemo<DataColumn<StockRow>[]>(
    () => [
      {
        id: "project",
        header: "ЖК",
        card: "sub",
        cell: (row) => row.projectName,
        sortValue: (row) => row.projectName,
        footer: () => "Итого",
      },
      {
        id: "material",
        header: "Материал",
        card: "title",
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
        actions={
          can.create ? (
            <Button variant="primary" onClick={() => setCreating(true)}>
              + Позиция
            </Button>
          ) : null
        }
      />
      <DataTable
        moreItems={[{ label: "Скачать CSV", onSelect: exportCsv }]}
        search={false}
        toolbar={<TextField className="w-full sm:w-72" aria-label="Поиск" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Материал или ЖК" autoComplete="off" />}
        rows={rows}
        columns={columns}
        getRowId={(row) => row.id}
        empty="Нет остатков"
        onRowClick={can.edit ? (row) => setEditing(state.stocks.find((item) => item.id === row.id) ?? null) : undefined}
      />
      <StockModal
        key={editing?.id ?? (creating ? "new" : "closed")}
        open={creating || Boolean(editing)}
        stock={editing}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
      />
    </>
  );
}

function StockModal({ open, stock, onClose }: { open: boolean; stock: Stock | null; onClose: () => void }) {
  const state = useAppState();
  const actions = useActions();
  const can = useCan("warehouse");
  const [projectId, setProjectId] = useState(stock?.projectId ?? state.projects[0]?.id ?? "");
  const [material, setMaterial] = useState(stock?.material ?? "");
  const [unit, setUnit] = useState(stock?.unit ?? "");
  const [quantity, setQuantity] = useState(stock ? String(stock.quantity) : "0");
  const [priceUsd, setPriceUsd] = useState(stock ? String(stock.avgPriceUsd) : "0");
  const [priceTjs, setPriceTjs] = useState(stock ? String(stock.avgPriceTjs) : "0");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<StockField, string>>>({});
  const clearField = (key: StockField) => setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  function close() {
    setError("");
    setFieldErrors({});
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving || deleting) return;
    const qty = parseAmount(quantity);
    const usd = parseAmount(priceUsd);
    const tjs = parseAmount(priceTjs);
    const found: Partial<Record<StockField, string>> = {};
    if (!projectId) found.projectId = "Выберите ЖК";
    if (!material.trim()) found.material = "Укажите материал";
    if (!unit.trim()) found.unit = "Укажите единицу";
    if (!(qty >= 0)) found.quantity = quantity.trim() ? "Неотрицательное число" : "Укажите количество";
    if (!(usd >= 0)) found.priceUsd = priceUsd.trim() ? "Неотрицательное число" : "Укажите цену";
    if (!(tjs >= 0)) found.priceTjs = priceTjs.trim() ? "Неотрицательное число" : "Укажите цену";
    setFieldErrors(found);
    if (Object.keys(found).length > 0) {
      setError("");
      focusFirstInvalid();
      return;
    }
    setSaving(true);
    const result = stock
      ? await actions.updateStock(stock.id, { material: material.trim(), unit: unit.trim(), quantity: qty, avgPriceUsd: usd, avgPriceTjs: tjs })
      : await actions.addStock({ projectId, material: material.trim(), unit: unit.trim(), quantity: qty, avgPriceUsd: usd, avgPriceTjs: tjs });
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    onClose();
  }

  async function remove() {
    if (!stock) return;
    setDeleting(true);
    const result = await actions.deleteStock(stock.id);
    setDeleting(false);
    if (!result.ok) {
      setError(result.reason);
      setConfirmDelete(false);
      return;
    }
    onClose();
  }

  return (
    <Modal
      open={open}
      title={stock ? "Позиция склада" : "Новая позиция склада"}
      onClose={close}
      footer={
        stock && can.edit && confirmDelete ? (
          <>
            <span className="mr-auto text-[12px] text-bad-ink">Позиция будет удалена без возможности восстановления.</span>
            <Button onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="danger" onClick={remove} disabled={deleting}>
              {deleting ? "Удаляю…" : "Удалить безвозвратно"}
            </Button>
          </>
        ) : (
          <>
            {stock && can.edit ? (
              <span className="mr-auto">
                <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={saving || deleting}>
                  Удалить позицию
                </Button>
              </span>
            ) : null}
            <Button onClick={close}>Отмена</Button>
            <Button variant="primary" type="submit" form="stock-form" disabled={saving || deleting}>
              {saving ? "Сохраняю…" : "Сохранить"}
            </Button>
          </>
        )
      }
    >
      <form id="stock-form" className="grid grid-cols-2 gap-3" onSubmit={submit}>
        <SelectField className="col-span-2" label="ЖК" value={projectId} disabled={Boolean(stock)} error={fieldErrors.projectId} onChange={(event) => { setProjectId(event.target.value); clearField("projectId"); }}>
          {state.projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </SelectField>
        <TextField className="col-span-2" label="Материал" value={material} error={fieldErrors.material} onChange={(event) => { setMaterial(event.target.value); clearField("material"); }} autoComplete="off" />
        <TextField label="Ед." value={unit} error={fieldErrors.unit} onChange={(event) => { setUnit(event.target.value); clearField("unit"); }} placeholder="шт" list="stock-units" autoComplete="off" />
        <NumberField
          label="Количество"
          value={quantity}
          error={fieldErrors.quantity}
          hint={stock && parseAmount(quantity) !== stock.quantity && parseAmount(quantity) >= 0 ? `Было ${formatQty(stock.quantity)} ${stock.unit}` : undefined}
          onChange={(event) => { setQuantity(event.target.value); clearField("quantity"); }}
          autoComplete="off"
        />
        <NumberField label="Средняя цена USD" value={priceUsd} error={fieldErrors.priceUsd} onChange={(event) => { setPriceUsd(event.target.value); clearField("priceUsd"); }} autoComplete="off" />
        <NumberField label="Средняя цена TJS" value={priceTjs} error={fieldErrors.priceTjs} onChange={(event) => { setPriceTjs(event.target.value); clearField("priceTjs"); }} autoComplete="off" />
        <datalist id="stock-units">
          <option value="т" />
          <option value="м³" />
          <option value="шт" />
          <option value="мешок" />
          <option value="м" />
        </datalist>
        <p className="col-span-2 text-[12px] leading-5 text-secondary">
          Приход — накладной, расход — заявкой. Ручная правка остатка попадает в журнал действий: было и стало. Удаление запрещено, пока на материал есть открытая заявка.
        </p>
        {error ? (
          <Alert className="col-span-2">
            {error}
          </Alert>
        ) : null}
      </form>
    </Modal>
  );
}
