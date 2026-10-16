"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode, type UIEvent } from "react";
import { flexRender, getCoreRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from "@tanstack/react-table";
import { cn } from "./cn";

export interface DataColumn<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  numeric?: boolean;
  footer?: (rows: T[]) => ReactNode;
  sortValue?: (row: T) => string | number;
  width?: string;
}

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  empty = "Нет записей",
  onRowClick,
  dense = false,
}: {
  rows: T[];
  columns: DataColumn<T>[];
  getRowId: (row: T) => string;
  empty?: string;
  onRowClick?: (row: T) => void;
  dense?: boolean;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const columnDefs = useMemo<ColumnDef<T>[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        header: column.header,
        accessorFn: (row) => column.sortValue?.(row) ?? "",
        cell: ({ row }) => column.cell(row.original),
        enableSorting: Boolean(column.sortValue),
      })),
    [columns],
  );
  const table = useReactTable({
    data: rows,
    columns: columnDefs,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId,
  });
  const height = dense ? "h-[30px]" : "h-9";
  const rowPx = dense ? 30 : 36;
  const model = table.getRowModel().rows;
  const virtual = model.length > 80;
  const scrollerRef = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const [range, setRange] = useState({ start: 0, end: 48 });

  function measure() {
    const node = scrollerRef.current;
    if (!node) return;
    const start = Math.max(0, Math.floor(node.scrollTop / rowPx) - 8);
    const end = Math.min(model.length, start + Math.ceil(node.clientHeight / rowPx) + 16);
    setRange((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  }

  useEffect(() => {
    if (!virtual) return;
    measure();
  }, [virtual, model.length, rowPx]);

  function onScroll(_event: UIEvent<HTMLDivElement>) {
    if (!virtual || frame.current) return;
    frame.current = window.requestAnimationFrame(() => {
      frame.current = 0;
      measure();
    });
  }

  const start = virtual ? range.start : 0;
  const end = virtual ? range.end : model.length;
  const visible = model.slice(start, end);
  const padTop = virtual ? start * rowPx : 0;
  const padBottom = virtual ? Math.max(0, (model.length - end) * rowPx) : 0;

  return (
    <div ref={scrollerRef} onScroll={onScroll} className="overflow-auto border border-line bg-surface" style={{ borderRadius: 6, maxHeight: "calc(100vh - 196px)", boxShadow: "0 1px 2px rgba(11, 13, 18, 0.04)" }}>
      <table className="w-full border-separate border-spacing-0 text-left text-[13px]">
        <thead className="sticky top-0 z-10">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header, index) => {
                const source = columns[index];
                return (
                  <th
                    key={header.id}
                    style={{ width: source?.width }}
                    className={cn(
                      "border-b border-line bg-subtle px-2 text-[12px] font-medium text-secondary",
                      height,
                      source?.numeric && "num text-right",
                    )}
                  >
                    {header.column.getCanSort() ? (
                      <button type="button" className={cn("inline-flex w-full items-center gap-1", source?.numeric && "justify-end")} onClick={header.column.getToggleSortingHandler()}>
                        {flexRender(header.column.columnDef.header, header.getContext())}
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
          {padTop > 0 ? (
            <tr aria-hidden>
              <td colSpan={columns.length} style={{ height: padTop, padding: 0, border: 0 }} />
            </tr>
          ) : null}
          {model.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-3 py-12 text-center text-[13px] text-secondary">
                {empty}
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
                  const source = columns[index];
                  return (
                    <td key={cell.id} className={cn("border-b border-line px-2 text-ink", height, source?.numeric && "num whitespace-nowrap text-right")}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  );
                })}
              </tr>
            ))
          )}
          {padBottom > 0 ? (
            <tr aria-hidden>
              <td colSpan={columns.length} style={{ height: padBottom, padding: 0, border: 0 }} />
            </tr>
          ) : null}
        </tbody>
        {columns.some((column) => column.footer) ? (
          <tfoot className="sticky bottom-0 z-10">
            <tr>
              {columns.map((column) => (
                <td key={column.id} className={cn("border-t border-line bg-subtle px-2 font-medium text-ink", height, column.numeric && "num text-right")}>
                  {column.footer ? column.footer(rows) : null}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}
