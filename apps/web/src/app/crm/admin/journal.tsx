"use client";

import { useEffect, useMemo, useState } from "react";
import { Alert, Button, Modal, SelectField, TextField } from "@wedom/ui";
import { apiGet, reasonOf } from "@/lib/api-client";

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

// Время показываем по Душанбе, как и сроки лицензий, а не по UTC сервера.
const timeFormat = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Asia/Dushanbe",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

type Scope = "all" | "changes" | "signins";
const SIGN_INS = new Set(["login", "login_code_failed", "logout"]);

/**
 * Журнал администраторов Samad: входы, изменения лицензий, учётные записи администраторов, закрытые ошибки.
 * Только чтение: из панели запись не меняется и не удаляется.
 */
export function JournalModal({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<{ rows: AdminActionRow[]; limit: number } | null>(null);
  const [error, setError] = useState("");
  const [admin, setAdmin] = useState("");
  const [scope, setScope] = useState<Scope>("changes");
  const [query, setQuery] = useState("");

  useEffect(() => {
    apiGet<{ rows: AdminActionRow[]; limit: number }>("/admin/actions")
      .then(setData)
      .catch((reason) => setError(reasonOf(reason)));
  }, []);

  const admins = useMemo(() => [...new Set((data?.rows ?? []).map((row) => row.adminEmail))].sort(), [data]);
  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (data?.rows ?? []).filter((row) => {
      if (admin && row.adminEmail !== admin) return false;
      if (scope === "changes" && SIGN_INS.has(row.action)) return false;
      if (scope === "signins" && !SIGN_INS.has(row.action)) return false;
      if (!needle) return true;
      return [row.targetLabel, row.details, row.adminEmail, row.ip].some((value) => value.toLowerCase().includes(needle));
    });
  }, [data, admin, scope, query]);

  return (
    <Modal open title="Журнал администраторов" onClose={onClose} footer={<Button onClick={onClose}>Готово</Button>}>
      <div className="grid gap-3">
        <div className="grid gap-2 md:grid-cols-3">
          <SelectField label="Что показать" value={scope} onChange={(event) => setScope(event.target.value as Scope)}>
            <option value="changes">Изменения</option>
            <option value="signins">Входы и выходы</option>
            <option value="all">Всё</option>
          </SelectField>
          <SelectField label="Администратор" value={admin} onChange={(event) => setAdmin(event.target.value)}>
            <option value="">Все</option>
            {admins.map((email) => (
              <option key={email} value={email}>
                {email}
              </option>
            ))}
          </SelectField>
          <TextField label="Поиск" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="компания, почта, адрес" />
        </div>
        {data === null && !error ? <p className="text-[13px] text-secondary" role="status">Загружаю…</p> : null}
        {data && rows.length === 0 ? <p className="text-[13px] text-secondary" role="status">Записей нет.</p> : null}
        {data && data.rows.length >= data.limit ? (
          <p className="text-[12px] leading-4 text-secondary">Показаны последние {data.limit} шагов; более ранние хранятся в базе.</p>
        ) : null}
        <ul className="grid">
          {rows.map((row) => (
            <li key={row.id} className="grid gap-0.5 border-b border-line py-2 last:border-b-0">
              <div className="flex flex-wrap items-baseline gap-x-2 text-[13px] leading-5">
                <span className={ALARM.has(row.action) ? "font-medium text-bad-ink" : "font-medium text-ink"}>{ACTION_TEXT[row.action] ?? row.action}</span>
                {row.targetLabel ? <span className="text-ink">{row.targetLabel}</span> : null}
              </div>
              {row.details ? <p className="break-words text-[12px] leading-4 text-secondary">{row.details}</p> : null}
              <p className="text-[12px] leading-4 text-muted">
                <span className="num">{timeFormat.format(new Date(row.at))}</span> · {row.adminEmail}
                {row.ip ? <span className="num"> · {row.ip}</span> : null}
              </p>
            </li>
          ))}
        </ul>
        {error ? <Alert>{error}</Alert> : null}
      </div>
    </Modal>
  );
}
