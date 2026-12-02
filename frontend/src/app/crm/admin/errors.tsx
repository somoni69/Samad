"use client";

import { useCallback, useEffect, useState } from "react";
import { ActionMenu, Alert, Badge, Button, DataTable, Modal, PageHeader, type DataColumn } from "@wedom/ui";
import { announceDone } from "@/lib/action-feedback";
import { apiGet, apiPost, reasonOf } from "@/lib/api-client";
import { adminTime, useAdmin, useAdminGuard } from "./admin-shell";

interface ErrorRow {
  id: string;
  source: string;
  message: string;
  stack: string;
  path: string;
  tenant: string | null;
  userEmail: string | null;
  userAgent: string;
  count: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface AdminErrors {
  open: number;
  rows: ErrorRow[];
}

const rowButton = "h-11 px-2 text-[12px] md:h-7";

/**
 * Сбои сервера (неожиданные 500) и экранов в браузерах клиентов: одна строка на одинаковый сбой со счётчиком.
 * «Закрыть» убирает строку, когда разобрались; тот же сбой снова откроет её. Записи старше 30 дней удаляются сами.
 */
export function ErrorsScreen() {
  const guard = useAdminGuard();
  const { refreshCounts } = useAdmin();
  const [data, setData] = useState<AdminErrors | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState<ErrorRow | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await apiGet<AdminErrors>("/admin/errors"));
    } catch (reason) {
      if (!guard(reason)) setError(reasonOf(reason));
    }
  }, [guard]);

  useEffect(() => {
    void load();
  }, [load]);

  async function resolve(path: string, done: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await apiPost(path, {});
      announceDone(done);
      setDetails(null);
      await load();
      refreshCounts();
    } catch (reason) {
      if (!guard(reason)) setError(reasonOf(reason));
    }
    setBusy(false);
  }

  const columns: DataColumn<ErrorRow>[] = [
    {
      id: "source",
      header: "Где",
      card: "value",
      width: "96px",
      sortValue: (row) => row.source,
      exportValue: (row) => (row.source === "api" ? "Сервер" : "Экран"),
      cell: (row) => <Badge tone={row.source === "api" ? "overdue" : "installment"}>{row.source === "api" ? "Сервер" : "Экран"}</Badge>,
    },
    {
      id: "message",
      header: "Ошибка",
      pin: true,
      wrap: true,
      card: "title",
      sortValue: (row) => row.message,
      exportValue: (row) => row.message,
      cell: (row) => (
        <span className="line-clamp-2 max-w-[28rem] break-words text-ink" title={row.message}>
          {row.message}
        </span>
      ),
    },
    {
      id: "where",
      header: "Адрес и кто",
      wrap: true,
      card: "sub",
      exportValue: (row) => [row.path, row.tenant, row.userEmail].filter(Boolean).join(" · "),
      cell: (row) => (
        <span className="flex min-w-0 flex-col text-[12px]">
          <span className="truncate text-secondary">{row.path || "без адреса"}</span>
          {row.tenant || row.userEmail ? <span className="truncate text-muted">{[row.tenant, row.userEmail].filter(Boolean).join(" · ")}</span> : null}
        </span>
      ),
    },
    { id: "count", header: "Раз", numeric: true, width: "64px", sortValue: (row) => row.count, cell: (row) => row.count },
    {
      id: "last",
      header: "Последний раз",
      numeric: true,
      card: "detail",
      sortValue: (row) => -Date.parse(row.lastSeenAt),
      exportValue: (row) => adminTime(row.lastSeenAt),
      cell: (row) => <span className="whitespace-nowrap">{adminTime(row.lastSeenAt)}</span>,
    },
    { id: "id", header: "Номер", hideByDefault: true, cell: (row) => <span className="num text-[12px]">{row.id}</span> },
    {
      id: "actions",
      header: "",
      card: "actions",
      cell: (row) => (
        <span className="inline-flex items-center gap-1">
          <Button className={rowButton} disabled={busy} onClick={() => void resolve(`/admin/errors/${encodeURIComponent(row.id)}/resolve`, "Ошибка закрыта")}>
            Закрыть
          </Button>
          <ActionMenu className={rowButton} items={[{ label: "Подробности", onSelect: () => setDetails(row) }]} />
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Ошибки"
        description="Сбои сервера и экранов у клиентов. Одинаковые собраны в одну строку; записи старше 30 дней удаляются сами."
        actions={
          data && data.rows.length > 1 ? (
            <Button disabled={busy} onClick={() => void resolve("/admin/errors/resolve-all", "Все ошибки закрыты")}>
              Закрыть все
            </Button>
          ) : null
        }
      />
      {error ? (
        <div className="mb-3">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      {data === null && !error ? (
        <p className="text-[13px] text-secondary" role="status">
          Загружаю ошибки…
        </p>
      ) : null}
      {data && data.open > data.rows.length ? <p className="mb-2 text-[12px] leading-4 text-secondary">Показаны последние {data.rows.length} из {data.open}.</p> : null}
      {data ? <DataTable label="Ошибки" rows={data.rows} columns={columns} getRowId={(row) => row.id} empty="Открытых ошибок нет" exportName="samad-errors" compactTools /> : null}
      {details ? (
        <Modal
          open
          title="Подробности ошибки"
          onClose={() => setDetails(null)}
          footer={
            <>
              <Button onClick={() => setDetails(null)}>Готово</Button>
              <Button variant="primary" disabled={busy} onClick={() => void resolve(`/admin/errors/${encodeURIComponent(details.id)}/resolve`, "Ошибка закрыта")}>
                Закрыть ошибку
              </Button>
            </>
          }
        >
          <div className="grid gap-2 text-[13px] leading-5">
            <p className="break-words text-ink">{details.message}</p>
            <p className="text-[12px] leading-4 text-secondary">
              {[details.path, details.tenant, details.userEmail].filter(Boolean).join(" · ") || "без адреса"} · впервые {adminTime(details.firstSeenAt)}, всего{" "}
              <span className="num">{details.count}</span> · <span className="num">{details.id}</span>
            </p>
            <pre className="num max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-ctl bg-canvas p-2 text-[11px] leading-4 text-secondary">
              {details.stack || "Стека нет"}
              {details.userAgent ? `\n\n${details.userAgent}` : ""}
            </pre>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
