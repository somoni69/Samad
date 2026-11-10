"use client";

import { formatDate, formatMoney, formatQty, type GanttRow, type WorkStatus } from "@wedom/shared";
import { Badge, DataTable, type DataColumn } from "@wedom/ui";

const WORK_LABEL: Record<WorkStatus, { label: string; tone: "installment" | "sold" | "available" | "overdue" }> = {
  done: { label: "Готово", tone: "sold" },
  run: { label: "Идёт", tone: "installment" },
  ahead: { label: "Впереди", tone: "available" },
  late: { label: "Опаздывает", tone: "overdue" },
};

const COLUMNS: DataColumn<GanttRow>[] = [
  {
    id: "stage",
    header: "Работа",
    cell: (row) => (
      <div className="min-w-0">
        <div className="truncate">{row.name}</div>
        {row.note ? <div className="truncate text-[11px] text-secondary">{row.note}</div> : null}
      </div>
    ),
    sortValue: (row) => row.name,
  },
  { id: "start", header: "План: начало", cell: (row) => <span className="num">{formatDate(row.start)}</span>, sortValue: (row) => row.start },
  { id: "end", header: "План: окончание", cell: (row) => <span className="num">{formatDate(row.end)}</span>, sortValue: (row) => row.end },
  {
    id: "fact",
    header: "Факт",
    // Редкие колонки скрыты, пока их не включат в «Колонках»; в выгрузку попадают всегда.
    hideByDefault: true,
    cell: (row) =>
      row.factStart ? (
        <span className="num whitespace-nowrap">
          {formatDate(row.factStart)}
          {row.factEnd ? ` — ${formatDate(row.factEnd)}` : " —…"}
        </span>
      ) : (
        <span className="text-secondary">нет</span>
      ),
    sortValue: (row) => row.factStart ?? "9999",
  },
  { id: "progress", header: "Готовность", numeric: true, cell: (row) => <span className="num">{formatQty(row.progress)}%</span>, sortValue: (row) => row.progress },
  {
    id: "status",
    header: "Статус",
    cell: (row) => {
      const meta = WORK_LABEL[row.status];
      return (
        <Badge tone={meta.tone}>
          {meta.label}
          {row.status === "late" && row.lateDays > 0 ? ` +${row.lateDays} дн.` : ""}
        </Badge>
      );
    },
    sortValue: (row) => row.status,
  },
  {
    id: "cost",
    header: "Стоимость",
    hideByDefault: true,
    numeric: true,
    cell: (row) => (row.costTjs !== null ? <span className="num whitespace-nowrap">{formatMoney(row.costTjs, "TJS")}</span> : <span className="text-secondary">—</span>),
    sortValue: (row) => row.costTjs ?? -1,
  },
];

export function StageTable({ rows, onSelect, initialQuery }: { rows: GanttRow[]; onSelect: (row: GanttRow) => void; initialQuery?: string }) {
  return <DataTable exportName="works" rows={rows} columns={COLUMNS} getRowId={(row) => row.id} onRowClick={onSelect} initialQuery={initialQuery} empty="График пока пуст" />;
}
