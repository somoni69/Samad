"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatDateTime, moduleByKey, type AppNotification } from "@wedom/shared";
import { Badge, Button, DataTable, KpiGrid, PageHeader, Tabs, type DataColumn } from "@wedom/ui";
import { run } from "@/lib/action-feedback";
import { useAppHref } from "@/lib/data-mode";
import { useJumpApply } from "@/lib/find-param";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";

type FilterId = "all" | "unread" | "critical" | "tasks";

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "unread", label: "Непрочитанные" },
  { id: "critical", label: "Критические" },
  { id: "tasks", label: "Задачи" },
];

function matches(row: AppNotification, filter: FilterId) {
  if (filter === "unread") return !row.read;
  if (filter === "critical") return row.critical;
  if (filter === "tasks") return row.rule === false && row.critical === false;
  return true;
}

export default function NotificationsPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const can = useCan("notifications");
  const appHref = useAppHref();
  const [filter, setFilter] = useState<FilterId>("all");
  const [query, setQuery] = useState("");
  // Переход из палитры: вкладка «Все» открыта по умолчанию, термин нужен только в поиске таблицы — но на
  // случай, когда человек до перехода сидел на «Непрочитанных», возвращаем его на «Все».
  useJumpApply((jump) => {
    if (!jump.find) return;
    setFilter("all");
    setQuery(jump.find);
  });

  const rows = useMemo(
    () => [...state.notifications].sort((a, b) => b.at.localeCompare(a.at)).filter((row) => matches(row, filter)),
    [state.notifications, filter],
  );

  const columns = useMemo<DataColumn<AppNotification>[]>(
    () => [
      {
        id: "at",
        header: "Время",
        numeric: true,
        width: "148px",
        sortValue: (row) => row.at,
        cell: (row) => formatDateTime(row.at),
      },
      {
        id: "author",
        header: "Автор",
        width: "220px",
        sortValue: (row) => row.author,
        cell: (row) => <span className="whitespace-nowrap">{row.author}</span>,
      },
      {
        id: "title",
        header: "Заголовок",
        sortValue: (row) => row.title,
        cell: (row) => (
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            {row.critical ? <Badge tone="overdue">Критическое</Badge> : null}
            {!row.read ? <Badge>Новое</Badge> : null}
            <span className={row.read ? "text-secondary" : "font-medium"}>{row.title}</span>
          </span>
        ),
      },
      {
        id: "body",
        header: "Текст",
        wrap: true,
        sortValue: (row) => row.body,
        cell: (row) => <span className={row.read ? "text-secondary" : "text-ink"}>{row.body}</span>,
      },
      {
        id: "href",
        header: "Ссылка",
        width: "168px",
        sortValue: (row) => row.href,
        cell: (row) => {
          // Stored hrefs are /app/…; in the CRM they must open the same section of the live product, not the demo.
          const module = moduleByKey(row.href.split("/")[2] ?? "");
          return (
            <Link href={appHref(row.href)} className="whitespace-nowrap text-navy">
              {module ? `Открыть: ${module.title}` : "Открыть"}
            </Link>
          );
        },
      },
      {
        id: "read",
        header: "Чтение",
        width: "124px",
        cell: (row) =>
          row.read ? (
            <span className="text-[12px] text-muted">Прочитано</span>
          ) : can.edit ? (
            <Button
              variant="ghost"
              className="h-8 px-2"
              aria-label={`Отметить прочитанным: ${row.title}`}
              onClick={async (event) => {
                event.stopPropagation();
                await run(actions.markNotificationRead(row.id));
              }}
            >
              Отметить
            </Button>
          ) : (
            <span className="text-[12px] text-secondary">Не прочитано</span>
          ),
      },
    ],
    [actions, appHref, can.edit],
  );

  const unread = state.notifications.filter((row) => !row.read).length;
  const critical = state.notifications.filter((row) => row.critical).length;
  const tasks = state.notifications.filter((row) => row.rule === false && row.critical === false).length;
  const readCount = state.notifications.length - unread;

  return (
    <>
      <PageHeader
        title="Уведомления"
        description="События правил, задачи и операционные сообщения."
        actions={
          can.edit ? (
            <>
              <Button
                variant="secondary"
                disabled={readCount === 0}
                title="Убрать прочитанные из списка; у коллег они остаются"
                onClick={async () => {
                  await run(actions.clearReadNotifications());
                }}
              >
                Скрыть прочитанные
              </Button>
              <Button
                variant="primary"
                disabled={unread === 0}
                onClick={async () => {
                  await run(actions.markAllRead());
                }}
              >
                Прочитать все
              </Button>
            </>
          ) : null
        }
      />
      <KpiGrid
        items={[
          { label: "Всего", value: String(state.notifications.length) },
          { label: "Непрочитанные", value: String(unread) },
          { label: "Критические", value: String(critical) },
          { label: "Задачи", value: String(tasks) },
        ]}
      />
      <Tabs tabs={FILTERS} value={filter} onChange={(id) => setFilter(id as FilterId)} />
      <DataTable initialQuery={query} exportName={can.export ? "notifications" : undefined} rows={rows} columns={columns} getRowId={(row) => row.id} empty="Нет уведомлений" />
    </>
  );
}
