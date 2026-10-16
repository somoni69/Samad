"use client";

import { isValidElement, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flexRender, getCoreRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from "@tanstack/react-table";
import { cn } from "./cn";

export interface DataColumn<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  numeric?: boolean;
  footer?: (rows: T[]) => ReactNode;
  sortValue?: (row: T) => string | number;
  /** Plain value for the Excel export and the search; falls back to sortValue and then to the text found in the cell. */
  exportValue?: (row: T) => string | number;
  width?: string;
}

const PAGE_SIZES = [25, 50, 100];

/** Text of a node tree without rendering components (strings, numbers, nested element children). */
function nodeText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join(" ");
  if (isValidElement(node)) return nodeText((node.props as { children?: ReactNode }).children);
  return "";
}

function csvCell(value: string) {
  const text = value.replace(/\s+/g, " ").trim();
  return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function download(filename: string, lines: string[]) {
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const toolButton =
  "inline-flex h-11 items-center gap-1 border border-line bg-surface px-2.5 text-[12px] text-ink transition-colors duration-[120ms] hover:border-strong hover:bg-canvas disabled:opacity-50 md:h-7";

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  empty = "Нет записей",
  onRowClick,
  dense = false,
  search,
  columnPicker,
  exportName,
  pageSize: initialPageSize = 50,
  toolbar,
}: {
  rows: T[];
  columns: DataColumn<T>[];
  getRowId: (row: T) => string;
  empty?: string;
  onRowClick?: (row: T) => void;
  dense?: boolean;
  /** Search box above the table: true/false, default on for more than 8 rows. */
  search?: boolean;
  /** «Колонки» selector: default on for more than 5 columns. */
  columnPicker?: boolean;
  /** File name (without extension) turns on the Excel and Печать buttons. */
  exportName?: string;
  pageSize?: number;
  /** Extra controls rendered on the left of the table toolbar. */
  toolbar?: ReactNode;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [query, setQuery] = useState("");
  const [hidden, setHidden] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [totals, setTotals] = useState(true);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [page, setPage] = useState(0);
  const pickerRef = useRef<HTMLDivElement>(null);

  const shown = useMemo(() => columns.filter((column) => !hidden.includes(column.id)), [columns, hidden]);
  const showSearch = search ?? rows.length > 8;
  const showPicker = columnPicker ?? columns.length > 5;

  const texts = useMemo(
    () =>
      showSearch || query
        ? rows.map((row) =>
            columns
              .map((column) => {
                const value = column.exportValue?.(row) ?? column.sortValue?.(row);
                return value !== undefined && value !== "" ? String(value) : nodeText(column.cell(row));
              })
              .join(" ")
              .toLowerCase(),
          )
        : null,
    [rows, columns, showSearch, query],
  );
  const needle = query.trim().toLowerCase();
  const filtered = useMemo(() => (needle && texts ? rows.filter((_, index) => texts[index]?.includes(needle)) : rows), [rows, texts, needle]);

  const columnDefs = useMemo<ColumnDef<T>[]>(
    () =>
      shown.map((column) => ({
        id: column.id,
        header: column.header,
        accessorFn: (row) => column.sortValue?.(row) ?? "",
        cell: ({ row }) => column.cell(row.original),
        enableSorting: Boolean(column.sortValue),
      })),
    [shown],
  );
  const table = useReactTable({
    data: filtered,
    columns: columnDefs,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId,
  });
  const height = dense ? "h-[30px]" : "h-9";
  const model = table.getRowModel().rows;
  const pages = Math.max(1, Math.ceil(model.length / pageSize));
  const current = Math.min(page, pages - 1);
  const first = model.length === 0 ? 0 : current * pageSize + 1;
  const last = Math.min(model.length, (current + 1) * pageSize);
  const visible = model.slice(current * pageSize, current * pageSize + pageSize);

  useEffect(() => setPage(0), [needle, pageSize, sorting]);
  useEffect(() => {
    if (!pickerOpen) return;
    const close = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) setPickerOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [pickerOpen]);

  function exportExcel() {
    const sorted = model.map((row) => row.original);
    const lines = [
      shown.map((column) => csvCell(column.header)).join(";"),
      ...sorted.map((row) =>
        shown
          .map((column) => {
            const value = column.exportValue?.(row) ?? column.sortValue?.(row);
            return csvCell(value !== undefined && value !== "" ? String(value) : nodeText(column.cell(row)));
          })
          .join(";"),
      ),
    ];
    download(`${exportName ?? "table"}.csv`, lines);
  }

  const hasFooter = shown.some((column) => column.footer);
  const hasTools = showSearch || showPicker || exportName || toolbar || hasFooter;

  return (
    <div className="border border-line bg-surface" style={{ borderRadius: 6, boxShadow: "0 1px 2px rgba(11, 13, 18, 0.04)" }}>
      {hasTools ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-2 py-1.5 print:hidden">
          {toolbar}
          {showSearch ? (
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Поиск"
              aria-label="Поиск по таблице"
              className="h-11 w-full min-w-0 border border-line bg-surface px-2 text-[13px] text-ink outline-none transition-[border-color,box-shadow] duration-[120ms] placeholder:text-muted hover:border-strong focus:border-navy focus:shadow-[0_0_0_3px_#d2dffa] sm:w-56 md:h-7 md:text-[12px]"
              style={{ borderRadius: 6 }}
            />
          ) : null}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {hasFooter ? (
              <button type="button" className={toolButton} style={{ borderRadius: 6 }} aria-pressed={totals} onClick={() => setTotals((value) => !value)}>
                {totals ? "Скрыть итоги" : "Показать итоги"}
              </button>
            ) : null}
            {showPicker ? (
              <div ref={pickerRef} className="relative">
                <button type="button" className={toolButton} style={{ borderRadius: 6 }} aria-expanded={pickerOpen} onClick={() => setPickerOpen((value) => !value)}>
                  {hidden.length ? `Колонки · ${shown.length}/${columns.length}` : "Все колонки"}
                </button>
                {pickerOpen ? (
                  <div className="absolute right-0 z-20 mt-1 max-h-72 w-56 overflow-auto border border-line bg-surface p-1.5 text-[13px]" style={{ borderRadius: 6, boxShadow: "0 8px 24px rgba(11, 13, 18, 0.12)" }}>
                    {columns.map((column) => {
                      const on = !hidden.includes(column.id);
                      return (
                        <label key={column.id} className="flex h-9 cursor-pointer items-center gap-2 px-1.5 hover:bg-canvas md:h-7" style={{ borderRadius: 4 }}>
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[#2B5ED3]"
                            checked={on}
                            disabled={on && shown.length === 1}
                            onChange={() => setHidden((list) => (on ? [...list, column.id] : list.filter((id) => id !== column.id)))}
                          />
                          <span className="truncate">{column.header || column.id}</span>
                        </label>
                      );
                    })}
                    {hidden.length ? (
                      <button type="button" className="mt-1 h-9 w-full text-[12px] text-navy hover:bg-canvas md:h-7" style={{ borderRadius: 4 }} onClick={() => setHidden([])}>
                        Показать все
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
            {exportName ? (
              <>
                <button type="button" className={toolButton} style={{ borderRadius: 6 }} onClick={exportExcel}>
                  Excel
                </button>
                <button type="button" className={toolButton} style={{ borderRadius: 6 }} onClick={() => window.print()}>
                  Печать
                </button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className="overflow-auto print:max-h-none print:overflow-visible" style={{ maxHeight: "calc(100vh - 236px)" }}>
        <table className="w-full border-separate border-spacing-0 text-left text-[13px]">
          <thead className="sticky top-0 z-10">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header, index) => {
                  const source = shown[index];
                  const dir = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      style={{ width: source?.width }}
                      aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined}
                      className={cn("border-b border-line bg-subtle px-2 text-[12px] font-medium text-secondary", height, source?.numeric && "num text-right")}
                    >
                      {header.column.getCanSort() ? (
                        <button type="button" className={cn("inline-flex min-h-11 w-full items-center gap-1 hover:text-ink md:min-h-0", source?.numeric && "justify-end")} onClick={header.column.getToggleSortingHandler()}>
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <span aria-hidden className={cn("text-[10px] leading-none", dir ? "text-navy" : "text-strong")}>
                            {dir === "asc" ? "▲" : dir === "desc" ? "▼" : "↕"}
                          </span>
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {model.length === 0 ? (
              <tr>
                <td colSpan={shown.length} className="px-3 py-12 text-center text-[13px] text-secondary">
                  {needle ? "Ничего не найдено" : empty}
                </td>
              </tr>
            ) : (
              visible.map((row) => (
                <tr
                  key={row.id}
                  className={cn("transition-colors duration-100 even:bg-[#fafbfd] hover:bg-[#eff3fb]", onRowClick && "cursor-pointer")}
                  onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                >
                  {row.getVisibleCells().map((cell, index) => {
                    const source = shown[index];
                    return (
                      <td key={cell.id} className={cn("border-b border-line px-2 text-ink", height, source?.numeric && "num whitespace-nowrap text-right")}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
          {hasFooter && totals ? (
            <tfoot className="sticky bottom-0 z-10">
              <tr>
                {shown.map((column, index) => (
                  <td key={column.id} className={cn("border-t border-line bg-subtle px-2 font-medium text-ink", height, column.numeric && "num text-right")}>
                    {column.footer ? column.footer(filtered) : index === 0 ? "Итого" : null}
                  </td>
                ))}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      {model.length > 10 || filtered.length !== rows.length ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-2 py-1.5 text-[12px] text-secondary print:hidden">
          <span className="num">
            {first}–{last} из {model.length}
            {filtered.length !== rows.length ? ` (всего ${rows.length})` : ""}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1">
              Строк
              <select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))} className="h-11 border border-line bg-surface px-1 text-[12px] text-ink md:h-7" style={{ borderRadius: 4 }}>
                {PAGE_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <span className="num">
              Стр. {current + 1} из {pages}
            </span>
            {([
              ["«", 0, "Первая страница"],
              ["‹", current - 1, "Предыдущая страница"],
              ["›", current + 1, "Следующая страница"],
              ["»", pages - 1, "Последняя страница"],
            ] as const).map(([label, target, name]) => (
              <button
                key={label}
                type="button"
                aria-label={name}
                disabled={target < 0 || target > pages - 1 || target === current}
                onClick={() => setPage(target)}
                className="inline-flex h-11 w-11 items-center justify-center border border-line bg-surface text-[14px] text-ink transition-colors duration-[120ms] hover:border-strong hover:bg-canvas disabled:opacity-40 md:h-7 md:w-7"
                style={{ borderRadius: 4 }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}