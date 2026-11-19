"use client";

import { useEffect, useMemo, useState } from "react";
import { Alert, DataTable, Filters, PageHeader, SelectField, Tabs, TextField, type DataColumn } from "@wedom/ui";
import { apiGet, reasonOf } from "@/lib/api-client";
import { adminTime, useAdminGuard } from "./admin-shell";

interface AdminActionRow {
  id: string;
  at: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  details: string;
  ip: string;
}

const ACTION_TEXT: Record<string, string> = {
  login: "Вошёл",
  login_code_failed: "Неверный код при входе",
  logout: "Вышел",
  update_licence: "Изменил лицензию",
  admin_created: "Добавил администратора",
  admin_updated: "Изменил администратора",
  own_password_changed: "Сменил свой пароль",
  own_two_factor_reset: "Сбросил своё приложение для кодов",
  errors_resolved: "Закрыл ошибки",
  company_created: "Подключил компанию",
  invite_sent: "Отправил письмо директору",
  request_updated: "Изменил заявку",
};

/** Неверный код при верном пароле — повод проверить, не утёк ли пароль: строка выделена. */
const ALARM = new Set(["login_code_failed"]);
const SIGN_INS = new Set(["login", "login_code_failed", "logout"]);


type Scope = "changes" | "signins" | "all";

/** Журнал администраторов Samad. Только чтение: из панели запись не меняется и не удаляется. */
export function JournalScreen() {
  const guard = useAdminGuard();
  const [data, setData] = useState<{ rows: AdminActionRow[]; limit: number } | null>(null);
  const [error, setError] = useState("");
  const [scope, setScope] = useState<Scope>("changes");
  const [admin, setAdmin] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    apiGet<{ rows: AdminActionRow[]; limit: number }>("/admin/actions")
      .then(setData)
      .catch((reason) => {
        if (!guard(reason)) setError(reasonOf(reason));
      });
  }, [guard]);

  const all = data?.rows ?? [];
  const admins = useMemo(() => [...new Set(all.map((row) => row.adminEmail))].sort(), [all]);
  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return all.filter((row) => {
      if (admin && row.adminEmail !== admin) return false;
      if (scope === "changes" && SIGN_INS.has(row.action)) return false;
      if (scope === "signins" && !SIGN_INS.has(row.action)) return false;
      if (!needle) return true;
      return [row.targetLabel, row.details, row.adminEmail, row.ip].some((value) => value.toLowerCase().includes(needle));
    });
  }, [all, admin, scope, query]);

  const columns: DataColumn<AdminActionRow>[] = [
    {
      id: "at",
      header: "Когда",
      numeric: true,
      card: "detail",
      width: "136px",
      sortValue: (row) => -Date.parse(row.at),
      exportValue: (row) => adminTime(row.at),
      cell: (row) => <span className="whitespace-nowrap">{adminTime(row.at)}</span>,
    },
    {
      id: "action",
      header: "Что сделал",
      pin: true,
      card: "title",
      sortValue: (row) => ACTION_TEXT[row.action] ?? row.action,
      exportValue: (row) => ACTION_TEXT[row.action] ?? row.action,
      cell: (row) => <span className={ALARM.has(row.action) ? "font-medium text-bad-ink" : "font-medium text-ink"}>{ACTION_TEXT[row.action] ?? row.action}</span>,
    },
    {
      id: "target",
      header: "Кого или что",
      card: "sub",
      sortValue: (row) => row.targetLabel,
      exportValue: (row) => row.targetLabel,
      cell: (row) => (row.targetLabel ? <span className="text-ink">{row.targetLabel}</span> : <span className="text-muted">—</span>),
    },
    {
      id: "details",
      header: "Подробности",
      wrap: true,
      exportValue: (row) => row.details,
      cell: (row) =>
        row.details ? (
          <span className="line-clamp-2 max-w-96 text-secondary" title={row.details}>
            {row.details}
          </span>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    { id: "admin", header: "Администратор", card: "detail", sortValue: (row) => row.adminEmail, cell: (row) => <span className="text-secondary">{row.adminEmail}</span> },
    { id: "ip", header: "IP", hideByDefault: true, sortValue: (row) => row.ip, cell: (row) => <span className="num">{row.ip || "—"}</span> },
  ];

  return (
    <>
      <PageHeader title="Журнал администраторов" description="Что делали администраторы Samad: входы, лицензии, подключения, заявки. Только чтение." />
      <div className="page-controls">
        <Tabs
          variant="segmented"
          label="Что показать"
          value={scope}
          onChange={(id) => setScope(id as Scope)}
          tabs={[
            { id: "changes", label: "Изменения" },
            { id: "signins", label: "Входы и выходы" },
            { id: "all", label: "Всё" },
          ]}
        />
        <Filters
          primary={<TextField aria-label="Поиск по журналу" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="компания, почта, IP" />}
          activeCount={admin ? 1 : 0}
          onReset={() => setAdmin("")}
        >
          <SelectField label="Администратор" value={admin} onChange={(event) => setAdmin(event.target.value)}>
            <option value="">Все</option>
            {admins.map((email) => (
              <option key={email} value={email}>
                {email}
              </option>
            ))}
          </SelectField>
        </Filters>
      </div>
      {error ? <Alert>{error}</Alert> : null}
      {data === null && !error ? (
        <p className="text-[13px] text-secondary" role="status">
          Загружаю журнал…
        </p>
      ) : null}
      {data && data.rows.length >= data.limit ? <p className="mb-2 text-[12px] leading-4 text-secondary">Показаны последние {data.limit} шагов; более ранние хранятся в базе.</p> : null}
      {data ? <DataTable label="Журнал администраторов" rows={rows} columns={columns} getRowId={(row) => row.id} empty="Записей нет" search={false} exportName="samad-admin-journal" compactTools /> : null}
    </>
  );
}
