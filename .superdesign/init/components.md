# Shared UI

> **Snapshot before v2 «Проект» (October 2026).** Code below shows the pre-v2 components (Inter, navy #2B5ED3, radius 6).
> Current tokens and rules: `.superdesign/design-system.md`, `theme.md`; current sources: `packages/ui/src/*`, `apps/web/src/components/*`, `apps/web/src/features/marketing/*`.

Next.js 15, React 19, Tailwind CSS 4, custom kit in packages/ui. No third-party component library.

### packages/ui/src/button.tsx

```tsx
import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "danger" | "ghost";

export function Button({
  variant = "secondary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex h-8 items-center justify-center gap-1.5 px-3 text-[13px] font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-navy text-white hover:bg-navy-hover",
        variant === "secondary" && "border border-line bg-surface text-ink hover:border-strong",
        variant === "danger" && "border border-[#B91C1C] bg-surface text-[#7F1D1D] hover:bg-[#FEE2E2]",
        variant === "ghost" && "text-secondary hover:bg-subtle hover:text-ink",
        className,
      )}
      style={{ borderRadius: 6 }}
      {...props}
    />
  );
}

```

### packages/ui/src/fields.tsx

```tsx
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "./cn";

const control =
  "h-8 w-full border border-line bg-surface px-2 text-[13px] text-ink outline-none placeholder:text-muted focus:border-strong";

export function TextField({
  label,
  hint,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1 text-[12px] text-secondary", className)}>
      {label ? <span>{label}</span> : null}
      <input {...props} className={control} style={{ borderRadius: 4 }} />
      {hint ? <span className="text-muted">{hint}</span> : null}
    </label>
  );
}

export function NumberField(props: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return <TextField {...props} inputMode="decimal" className={cn("num", props.className)} />;
}

export function TextArea({
  label,
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className={cn("flex flex-col gap-1 text-[12px] text-secondary", className)}>
      {label ? <span>{label}</span> : null}
      <textarea {...props} className="min-h-20 w-full border border-line bg-surface px-2 py-1.5 text-[13px] text-ink outline-none focus:border-strong" style={{ borderRadius: 4 }} />
    </label>
  );
}

export function SelectField({
  label,
  children,
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label?: string; children: ReactNode }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1 text-[12px] text-secondary", className)}>
      {label ? <span>{label}</span> : null}
      <select {...props} className={cn(control, "pr-6")} style={{ borderRadius: 4 }}>
        {children}
      </select>
    </label>
  );
}

```

### packages/ui/src/badge.tsx

```tsx
import type { ReactNode } from "react";

const TONES = {
  available: { background: "#FFFFFF", border: "#94A3B8", color: "#1E293B" },
  reserved: { background: "#FEF9C3", border: "#CA8A04", color: "#713F12" },
  installment: { background: "#E0F2FE", border: "#0369A1", color: "#0C4A6E" },
  sold: { background: "#DCFCE7", border: "#15803D", color: "#14532D" },
  overdue: { background: "#FEE2E2", border: "#B91C1C", color: "#7F1D1D" },
  neutral: { background: "#ECEEF1", border: "#D8DCE2", color: "#111315" },
} as const;

export type BadgeTone = keyof typeof TONES;

export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  const palette = TONES[tone];
  return (
    <span
      className="inline-flex h-5 items-center px-1.5 text-[11px] font-medium leading-none"
      style={{ background: palette.background, color: palette.color, border: `1px solid ${palette.border}`, borderRadius: 4 }}
    >
      {children}
    </span>
  );
}

export const STATUS_LABEL = {
  available: "В продаже",
  reserved: "В оформлении",
  installment: "В рассрочке",
  sold: "Продано",
} as const;

```

### packages/ui/src/modal.tsx

```tsx
"use client";

import { useEffect, type ReactNode } from "react";
import { Button } from "./button";

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#111315]/40 px-4 py-10" role="presentation" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-xl border border-line bg-surface"
        style={{ borderRadius: 6, boxShadow: "0 2px 6px rgba(17, 19, 21, 0.08)" }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-[15px] font-semibold tracking-tight text-ink">{title}</h2>
          <Button variant="ghost" onClick={onClose} aria-label="Закрыть">
            Закрыть
          </Button>
        </div>
        <div className="px-4 py-4">{children}</div>
        {footer ? <div className="flex justify-end gap-2 border-t border-line px-4 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}

```

### packages/ui/src/data-table.tsx

```tsx
"use client";

import { useMemo, useState, type ReactNode } from "react";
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

  return (
    <div className="overflow-auto border border-line bg-surface" style={{ borderRadius: 6, maxHeight: "calc(100vh - 196px)" }}>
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
                      "border-b border-line bg-subtle px-2 text-[11px] font-medium uppercase tracking-[0.04em] text-secondary",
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
          {table.getRowModel().rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-3 py-8 text-center text-secondary">
                {empty}
              </td>
            </tr>
          ) : (
            table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                className={cn("hover:bg-canvas", onRowClick && "cursor-pointer")}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
              >
                {row.getVisibleCells().map((cell, index) => {
                  const source = columns[index];
                  return (
                    <td key={cell.id} className={cn("border-b border-line px-2 text-ink", height, source?.numeric && "num text-right")}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  );
                })}
              </tr>
            ))
          )}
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

```

### packages/ui/src/chrome.tsx

```tsx
"use client";

import type { ReactNode } from "react";
import { cn } from "./cn";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
      <div>
        <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-ink">{title}</h1>
        {description ? <p className="mt-1 max-w-3xl text-[13px] leading-5 text-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function KpiGrid({ items }: { items: { label: string; value: string; hint?: string }[] }) {
  return (
    <div className="mb-3 grid border border-line bg-surface" style={{ borderRadius: 6, gridTemplateColumns: `repeat(${Math.max(items.length, 1)}, minmax(0, 1fr))` }}>
      {items.map((item, index) => (
        <div key={item.label} className={cn("px-3 py-2", index > 0 && "border-l border-line")}>
          <div className="text-[12px] text-secondary">{item.label}</div>
          <div className="num mt-1 text-[18px] font-medium text-ink">{item.value}</div>
          {item.hint ? <div className="mt-0.5 text-[12px] text-muted">{item.hint}</div> : null}
        </div>
      ))}
    </div>
  );
}

export function Tabs({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="mb-3 flex gap-1 border-b border-line">
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cn("h-9 px-3 text-[13px]", active ? "border-b-2 border-navy font-medium text-ink" : "text-secondary hover:text-ink")}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="mb-3 flex flex-wrap items-end gap-2 border border-line bg-surface px-3 py-2" style={{ borderRadius: 6 }}>{children}</div>;
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cn("border border-line bg-surface", className)} style={{ borderRadius: 6 }}>
      {children}
    </section>
  );
}

```

### packages/ui/src/cn.ts

```ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...values: ClassValue[]) {
  return twMerge(clsx(values));
}

```

### packages/ui/src/index.ts

```ts
"use client";

export { Button } from "./button";
export { TextField, NumberField, TextArea, SelectField } from "./fields";
export { Badge, STATUS_LABEL, type BadgeTone } from "./badge";
export { Modal } from "./modal";
export { DataTable, type DataColumn } from "./data-table";
export { PageHeader, KpiGrid, Tabs, FilterBar, Panel } from "./chrome";
export { cn } from "./cn";

```

### apps/web/src/components/brand/wordmark.tsx

```tsx
export function Wordmark({ size = 22, onDark = false }: { size?: number; onDark?: boolean }) {
  const dot = Math.max(3, Math.round(size * 0.16));
  return (
    <span
      className="inline-flex items-baseline leading-none select-none"
      style={{ fontSize: size, fontWeight: 800, letterSpacing: "-0.06em" }}
    >
      <span style={{ color: "#2B5ED3" }}>
        W
        <span className="relative inline-block">
          e
          <span
            aria-hidden
            className="absolute left-1/2 -translate-x-1/2 rounded-full"
            style={{ width: dot, height: dot, background: "#2B5ED3", top: -dot * 0.35 }}
          />
        </span>
      </span>
      <span style={{ color: onDark ? "#FFFFFF" : "#0B0D12" }}>Dom</span>
    </span>
  );
}

```
