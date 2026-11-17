"use client";

import { useCallback, useEffect, useState } from "react";
import { formatDateTime } from "@wedom/shared";
import { Alert, Badge, Button, Modal } from "@wedom/ui";
import { apiGet, apiPost, reasonOf } from "@/lib/api-client";

export interface AdminErrors {
  open: number;
  rows: {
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
  }[];
}

const small = "h-11 px-2 text-[12px] md:h-7";

/**
 * Failures of the API (unexpected 500) and of the screens in customers' browsers, one row per distinct failure with
 * a counter. «Закрыть» hides a row once it is dealt with; the same failure happening again brings it back.
 */
export function ErrorsModal({ onClose, onCount }: { onClose: () => void; onCount: (open: number) => void }) {
  const [data, setData] = useState<AdminErrors | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await apiGet<AdminErrors>("/admin/errors");
      setData(next);
      onCount(next.open);
    } catch (reason) {
      setError(reasonOf(reason));
    }
  }, [onCount]);

  useEffect(() => {
    void load();
  }, [load]);

  async function resolve(path: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await apiPost(path, {});
      await load();
    } catch (reason) {
      setError(reasonOf(reason));
    }
    setBusy(false);
  }

  return (
    <Modal
      open
      title="Ошибки"
      onClose={onClose}
      footer={
        <>
          {data && data.rows.length > 1 ? (
            <Button disabled={busy} onClick={() => void resolve("/admin/errors/resolve-all")}>
              Закрыть все
            </Button>
          ) : null}
          <Button onClick={onClose}>Готово</Button>
        </>
      }
    >
      <div className="grid gap-3">
        <p className="text-[12px] leading-4 text-secondary">
          Сбои сервера и экранов у клиентов. Одинаковые сбои собраны в одну строку со счётчиком. Записи старше 30 дней удаляются сами.
        </p>
        {data === null && !error ? <p className="text-[13px] text-secondary" role="status">Загружаю…</p> : null}
        {data && data.rows.length === 0 ? <p className="text-[13px] text-ink" role="status">Открытых ошибок нет.</p> : null}
        {data && data.open > data.rows.length ? (
          <p className="text-[12px] leading-4 text-secondary">Показаны последние {data.rows.length} из {data.open}.</p>
        ) : null}
        <ul className="grid gap-2">
          {(data?.rows ?? []).map((row) => (
            <li key={row.id} className="rounded-ctl border border-line px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={row.source === "api" ? "overdue" : "installment"}>{row.source === "api" ? "Сервер" : "Экран"}</Badge>
                {row.count > 1 ? <span className="num text-[12px] text-secondary">× {row.count}</span> : null}
                <span className="num text-[12px] text-muted">{formatDateTime(row.lastSeenAt)}</span>
              </div>
              <p className="mt-1 break-words text-[13px] leading-5 text-ink">{row.message}</p>
              <p className="mt-1 break-words text-[12px] leading-4 text-muted">
                {[row.path, row.tenant, row.userEmail].filter(Boolean).join(" · ") || "без адреса"}
                <span className="num"> · {row.id}</span>
              </p>
              {expanded === row.id ? (
                <pre className="num mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-ctl bg-canvas p-2 text-[11px] leading-4 text-secondary">
                  {row.stack || "Стека нет"}
                  {row.userAgent ? `\n\n${row.userAgent}` : ""}
                </pre>
              ) : null}
              <div className="mt-2 flex flex-wrap gap-2">
                <Button className={small} onClick={() => setExpanded(expanded === row.id ? null : row.id)}>
                  {expanded === row.id ? "Скрыть подробности" : "Подробности"}
                </Button>
                <Button className={small} disabled={busy} onClick={() => void resolve(`/admin/errors/${encodeURIComponent(row.id)}/resolve`)}>
                  Закрыть
                </Button>
              </div>
            </li>
          ))}
        </ul>
        {error ? <Alert>{error}</Alert> : null}
      </div>
    </Modal>
  );
}
