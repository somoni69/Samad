"use client";

import { useCallback, useEffect, useState } from "react";
import { formatDateTime } from "@wedom/shared";
import { Badge, Button, DataTable, PageHeader, Panel, type DataColumn } from "@wedom/ui";
import { apiCompanySessions, apiRevokeSession, reasonOf, type ApiSession } from "@/lib/api-client";
import { useCan } from "@/lib/permissions";

/** Короткое имя устройства из user-agent: браузер и операционная система. */
function device(agent: string): string {
  const value = agent.trim();
  if (!value) return "Устройство неизвестно";
  const os = /Windows NT/i.test(value)
    ? "Windows"
    : /Mac OS X|Macintosh/i.test(value)
      ? "macOS"
      : /Android/i.test(value)
        ? "Android"
        : /iPhone|iPad|iPod/i.test(value)
          ? "iOS"
          : /Linux/i.test(value)
            ? "Linux"
            : "другая ОС";
  const browser = /Edg\//i.test(value)
    ? "Edge"
    : /OPR\/|Opera/i.test(value)
      ? "Opera"
      : /Chrome\//i.test(value)
        ? "Chrome"
        : /Firefox\//i.test(value)
          ? "Firefox"
          : /Safari\//i.test(value)
            ? "Safari"
            : "браузер";
  return `${browser} · ${os}`;
}

export default function SessionsPage() {
  const can = useCan("users");
  const [sessions, setSessions] = useState<ApiSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      // Директор видит все входы компании; каждому своя сессия видна по имени владельца.
      const result = await apiCompanySessions();
      setSessions(Array.isArray(result?.sessions) ? result.sessions : []);
    } catch (reason) {
      setError(reasonOf(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Без права раздела запрос не уходит: список всё равно не показывается.
    if (!can.view) return;
    void load();
  }, [can.view, load]);

  async function revoke(session: ApiSession) {
    if (busy) return;
    setBusy(session.id);
    setError("");
    try {
      await apiRevokeSession(session.id);
      await load();
    } catch (reason) {
      setError(reasonOf(reason));
    } finally {
      setBusy("");
    }
  }

  if (!can.view) {
    return (
      <>
        <PageHeader title="Активные сессии" description="Где сейчас работают сотрудники и какую сессию можно завершить." />
        <Panel className="px-4 py-6 text-[13px] text-secondary">
          Нет прав на этот раздел. Их выдаёт директор во вкладке «Права ролей».
        </Panel>
      </>
    );
  }

  const columns: DataColumn<ApiSession>[] = [
    {
      id: "owner",
      header: "Кто",
      width: "200px",
      sortValue: (row) => row.userName ?? row.userEmail ?? "",
      cell: (row) => (
        <span className="block truncate">
          {row.userName ?? row.userEmail ?? "—"}
          {row.userEmail ? <span className="block truncate text-[12px] text-muted">{row.userEmail}</span> : null}
        </span>
      ),
    },
    {
      id: "device",
      header: "Устройство",
      width: "200px",
      sortValue: (row) => device(row.userAgent),
      // Сырая строка user-agent («Mozilla/5.0 …») ничего не говорит человеку: полная — в подсказке.
      cell: (row) => (
        <span className="block truncate" title={row.userAgent || undefined}>
          {device(row.userAgent)}
        </span>
      ),
    },
    {
      id: "ip",
      header: "IP",
      numeric: true,
      width: "140px",
      sortValue: (row) => row.ip,
      cell: (row) => row.ip || "—",
    },
    {
      id: "createdAt",
      header: "Создана",
      numeric: true,
      width: "168px",
      sortValue: (row) => row.createdAt,
      cell: (row) => formatDateTime(row.createdAt),
    },
    {
      id: "lastSeenAt",
      header: "Активность",
      numeric: true,
      width: "168px",
      sortValue: (row) => row.lastSeenAt,
      cell: (row) => formatDateTime(row.lastSeenAt),
    },
    {
      // Статус и действие — разные колонки: «Сессия» говорит, чья это вкладка, «Действие» — что с ней можно сделать.
      id: "current",
      header: "Сессия",
      width: "140px",
      sortValue: (row) => (row.current ? 1 : 0),
      cell: (row) => (row.current ? <Badge tone="neutral">этот браузер</Badge> : <span className="text-secondary">другой вход</span>),
    },
    {
      id: "action",
      header: "Действие",
      width: "140px",
      cell: (row) =>
        row.current ? (
          <span className="text-[12px] text-muted">Выйти — в меню профиля</span>
        ) : (
          <Button
            variant="danger"
            className="h-8 text-[12px] md:h-8"
            disabled={Boolean(busy)}
            onClick={() => void revoke(row)}
          >
            {busy === row.id ? "Завершаю…" : "Завершить"}
          </Button>
        ),
    },
  ];

  const rows = [...sessions].sort((a, b) => (a.current === b.current ? b.lastSeenAt.localeCompare(a.lastSeenAt) : a.current ? -1 : 1));

  return (
    <>
      <PageHeader
        title="Активные сессии"
        description="Кто сейчас работает в системе и какую сессию можно завершить."
        actions={
          <Button onClick={() => void load()} disabled={loading}>
            {loading ? "Обновляю…" : "Обновить"}
          </Button>
        }
      />
      {error ? (
        <p className="mb-4 border border-line bg-surface px-3 py-2 text-[13px] text-bad-ink" role="alert">
          {error}
        </p>
      ) : null}
      {loading && rows.length === 0 ? (
        <Panel className="px-4 py-6 text-[13px] text-secondary">Загружаю живые сессии…</Panel>
      ) : rows.length === 0 ? (
        <Panel className="px-4 py-6 text-[13px] text-secondary">
          Активных сессий нет: сейчас в системе никто не работает.
        </Panel>
      ) : (
        <DataTable rows={rows} columns={columns} getRowId={(row) => row.id} empty="Сессий нет" search={false} columnPicker={false} />
      )}
    </>
  );
}
