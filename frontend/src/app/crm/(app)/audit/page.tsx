"use client";

import { useMemo, useState } from "react";
import { AUDIT_LIST_LIMIT, formatDateTime, type AuditEntry, type AppState } from "@wedom/shared";
import { DataTable, Filters, PageHeader, Panel, SelectField, TextField, type DataColumn } from "@wedom/ui";
import { auditActionLabel, auditEntityLabel, auditEntityName, shortId } from "@/lib/audit-labels";
import { useCan } from "@/lib/permissions";
import { useAppState } from "@/lib/app-state";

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

/** Объект записи словами: «Пользователь · Рахимов Зафар», а не `user usr-dir`; id — в подсказке и в выгрузке. */
function entityText(state: AppState, row: AuditEntry): { kind: string; name: string } {
  return {
    kind: auditEntityLabel(row.entity),
    name: auditEntityName(state, row.entity, row.entityId) ?? shortId(row.entityId),
  };
}

function columnsFor(state: AppState): DataColumn<AuditEntry>[] {
  return [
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
      width: "220px",
      sortValue: (row) => auditActionLabel(row.action),
      exportValue: (row) => auditActionLabel(row.action),
      cell: (row) => <span className="whitespace-nowrap" title={row.action}>{auditActionLabel(row.action)}</span>,
    },
    {
      id: "entity",
      header: "Объект",
      width: "260px",
      sortValue: (row) => {
        const { kind, name } = entityText(state, row);
        return `${kind} ${name}`;
      },
      exportValue: (row) => {
        const { kind, name } = entityText(state, row);
        return `${kind} ${name} (${row.entityId})`;
      },
      cell: (row) => {
        const { kind, name } = entityText(state, row);
        return (
          <span className="flex min-w-0 max-w-[260px] whitespace-nowrap" title={`${kind} ${name}`}>
            {kind}
            {/* Длинное имя без пробелов обрезается многоточием, а не растягивает таблицу за край экрана. */}
            <span className="ml-2 min-w-0 truncate text-secondary">{name}</span>
          </span>
        );
      },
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
}

export default function AuditPage() {
  const state = useAppState();
  const can = useCan("reports");
  const [actor, setActor] = useState("");
  const [action, setAction] = useState("");
  const [period, setPeriod] = useState<Period>("week");
  const [query, setQuery] = useState("");

  const entries = state.audit;
  const actors = useMemo(() => unique(entries.map((row) => row.actor)), [entries]);
  // Список действий — по подписи, а не по ключу: так «Вход» и «Выход» стоят рядом с похожими по смыслу, а не в порядке `add_…`, `delete_…`.
  const actions = useMemo(() => unique(entries.map((row) => row.action)).sort((a, b) => auditActionLabel(a).localeCompare(auditActionLabel(b), "ru")), [entries]);
  const columns = useMemo(() => columnsFor(state), [state]);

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
      .filter((row) => {
        if (!needle) return true;
        // Ищем и по тому, что человек видит (подписи, имя записи), и по ключам с id: старые ссылки и заметки ссылались на них.
        const { kind, name } = entityText(state, row);
        return `${auditActionLabel(row.action)} ${kind} ${name} ${row.entity} ${row.entityId} ${row.reason ?? ""}`.toLowerCase().includes(needle);
      })
      .sort((a, b) => newestFirst(a) - newestFirst(b));
  }, [entries, actor, action, period, query, state]);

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
        description={
          entries.length >= AUDIT_LIST_LIMIT
            ? `Кто, что и когда менял в данных компании. Показаны последние ${AUDIT_LIST_LIMIT} шагов; более ранние хранятся в базе.`
            : "Кто, что и когда менял в данных компании: входы, правки документов и ликвидации."
        }
      />
      <Filters
        activeCount={(actor ? 1 : 0) + (action ? 1 : 0) + (period !== "week" ? 1 : 0)}
        onReset={reset}
        primary={<TextField className="w-full" aria-label="Поиск" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Объект, номер или детали" />}
      >
        <SelectField label="Кто" value={actor} onChange={(event) => setActor(event.target.value)} className="md:min-w-44">
          <option value="">Все</option>
          {actors.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </SelectField>
        <SelectField label="Действие" value={action} onChange={(event) => setAction(event.target.value)} className="md:min-w-44">
          <option value="">Все</option>
          {actions.map((item) => (
            <option key={item} value={item}>
              {auditActionLabel(item)}
            </option>
          ))}
        </SelectField>
        <SelectField label="Период" value={period} onChange={(event) => setPeriod(event.target.value as Period)} className="md:min-w-36">
          {PERIODS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </SelectField>
      </Filters>
      {rows.length === 0 ? (
        <Panel className="px-4 py-6 text-[13px] text-secondary">
          {entries.length === 0
            ? "В журнале пока нет записей. Сюда попадёт каждое изменение в данных компании."
            : "Под выбранные условия не попал ни один шаг. Сбросьте фильтры или смените период."}
        </Panel>
      ) : (
        <DataTable
          compactTools
          rows={rows}
          columns={columns}
          getRowId={(row) => row.id}
          empty="Нет записей"
          exportName="audit"
          search={false}
        />
      )}
    </>
  );
}
