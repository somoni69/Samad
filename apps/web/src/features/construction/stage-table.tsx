"use client";

import { formatDate, formatQty, type GanttRow } from "@wedom/shared";
import { DataTable, type DataColumn } from "@wedom/ui";

const COLUMNS: DataColumn<GanttRow>[] = [
  {
    id: "stage",
    header: "Этап",
    cell: (row) => row.name,
    sortValue: (row) => row.name,
  },
  {
    id: "start",
    header: "Начало",
    cell: (row) => <span className="num">{formatDate(row.start)}</span>,
    sortValue: (row) => row.start,
  },
  {
    id: "end",
    header: "Окончание",
    cell: (row) => <span className="num">{formatDate(row.end)}</span>,
    sortValue: (row) => row.end,
  },
  {
    id: "progress",
    header: "Готовность",
    numeric: true,
    cell: (row) => <span className="num">{formatQty(row.progress)}%</span>,
    sortValue: (row) => row.progress,
  },
  {
    id: "delay",
    header: "Отставание",
    cell: (row) => (
      <span className={row.delayDays > 0 ? "num text-[#7F1D1D]" : "text-secondary"}>
        {row.delayDays > 0 ? `+${row.delayDays} дней` : "без отставания"}
      </span>
    ),
    sortValue: (row) => row.delayDays,
  },
];

export function StageTable({ rows, onSelect }: { rows: GanttRow[]; onSelect: (row: GanttRow) => void }) {
  return <DataTable exportName="stage-table" rows={rows} columns={COLUMNS} getRowId={(row) => row.id} onRowClick={onSelect} empty="Нет этапов" />;
}
