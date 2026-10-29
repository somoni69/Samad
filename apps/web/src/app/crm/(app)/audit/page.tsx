"use client";

import { useMemo, useState } from "react";
import { formatDateTime, type AuditEntry } from "@wedom/shared";
import { Button, DataTable, FilterBar, PageHeader, Panel, SelectField, TextField, type DataColumn } from "@wedom/ui";
import { useCan } from "@/lib/permissions";
import { useDemo } from "@/lib/use-demo";

type Period = "today" | "week" | "month" | "all";

const PERIODS: { id: Period; label: string }[] = [
  { id: "today", label: "Сегодня" },
  { id: "week", label: "7 дней" },
  { id: "month", label: "30 дней" },
  { id: "all", label: "Всё" },
];

/** Сдвиг бизнес-даты назад: тот же приём, что у готовых периодов в FilterBar. */
function shiftDays(day: string, days: number): string {
  return new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter((value) => value.trim().length > 0))].sort((a, b) => a.localeCompare(b));
}

/** Минус от времени: сортировка по возрастанию оставляет новые записи сверху. */
function newestFirst(row: AuditEntry): number {
  const stamp = Date.parse(row.at);
  return Number.isFinite(stamp) ? -stamp : 0;
}

const COLUMNS: DataColumn<AuditEntry>[] = [
  {
    id: "actor",
    header: "Кто",
    width: "180px",
    sortValue: (row) => row.actor,
    cell: (row) => row.actor,
  },
  {
    id: "action",
    header: "Действие",
    width: "200px",
    sortValue: (row) => row.action,
    cell: (row) => row.action,
  },
  {
    id: "entity",
    header: "Объект",
    width: "220px",
    sortValue: (row) => `${row.entity} ${row.entityId}`,
    cell: (row) => (
      <span className="whitespace-nowrap">
        {row.entity}
        <span className="ml-2 text-secondary">{row.entityId}</span>
      </span>
    ),
  },
  {
    id: "reason",
    header: "Детали",
    wrap: true,
    sortValue: (row) => row.reason ?? "",
    cell: (row) => row.reason ?? "—",
  },
  {
    id: "at",
    header: "Когда",
    numeric: true,
    width: "168px",
    sortValue: newestFirst,
    exportValue: (row) => formatDateTime(row.at),
    cell: (row) => formatDateTime(row.at),
  },
];

export default function AuditPage() {
  const state = useDemo();
  const can = useCan("reports");
  const [actor, setActor] = useState("");
  const [action, setAction] = useState("");
  const [period, setPeriod] = useState<Period>("week");
  const [query, setQuery] = useState("");

  const entries = state.audit;
  const actors = useMemo(() => unique(entries.map((row) => row.actor)), [entries]);
  const actions = useMemo(() => unique(entries.map((row) => row.action)), [entries]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const from = period === "all" ? "" : shiftDays(state.today, period === "today" ? 0 : period === "week" ? -6 : -29);
    const to = period === "all" ? "" : state.today;
    return entries
      .filter((row) => !actor || row.actor === actor)
      .filter((row) => !action || row.action === action)
      .filter((row) => {
        const day = row.at.slice(0, 10);
        return (!from || day >= from) && (!to || day <= to);
      })
      .filter((row) => !needle || `${row.entity} ${row.entityId} ${row.reason ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) => newestFirst(a) - newestFirst(b));
  }, [entries, actor, action, period, query, state.today]);

  const filtered = Boolean(actor || action || query || period !== "week");
  const reset = () => {
    setActor("");
    setAction("");
    setQuery("");
    setPeriod("week");
  };

  if (!can.view) {
    return (
      <>
        <PageHeader title="Журнал действий" description="Кто, что и когда менял в данных компании." />
        <Panel className="px-4 py-6 text-[13px] text-secondary">
          Нет прав на этот раздел. Их выдаёт директор во вкладке «Права ролей».
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Журнал действий"
        description="Кто, что и когда менял в данных компании: входы, правки документов и ликвидации."
      />
      <FilterBar>
        <SelectField label="Кто" value={actor} onChange={(event) => setActor(event.target.value)} className="min-w-44">
          <option value="">Все</option>
          {actors.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </SelectField>
        <SelectField label="Действие" value={action} onChange={(event) => setAction(event.target.value)} className="min-w-44">
          <option value="">Все</option>
          {actions.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </SelectField>
        <SelectField label="Период" value={period} onChange={(event) => setPeriod(event.target.value as Period)} className="min-w-36">
          {PERIODS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </SelectField>
        <TextField label="Поиск" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="объект, номер или детали" />
        {filtered ? (
          <Button variant="ghost" className="text-[12px] text-navy enabled:hover:bg-tint enabled:hover:text-navy-hover" onClick={reset}>
            Сбросить фильтры
          </Button>
        ) : null}
      </FilterBar>
      {rows.length === 0 ? (
        <Panel className="px-4 py-6 text-[13px] text-secondary">
          {entries.length === 0
            ? "В журнале пока нет записей. Сюда попадёт каждое изменение в данных компании."
            : "Под выбранные условия не попал ни один шаг. Сбросьте фильтры или смените период."}
        </Panel>
      ) : (
        <DataTable
          rows={rows}
          columns={COLUMNS}
          getRowId={(row) => row.id}
          empty="Нет записей"
          exportName="audit"
          search={false}
        />
      )}
    </>
  );
}
