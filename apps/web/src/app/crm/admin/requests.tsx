"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Badge, Button, Modal, SelectField, TextArea, TextField } from "@wedom/ui";
import { apiGet, apiPatch, apiPost, reasonOf } from "@/lib/api-client";

export interface ContactRequestRow {
  id: string;
  createdAt: string;
  name: string;
  phone: string;
  company: string;
  email: string;
  comment: string;
  source: string;
  status: "new" | "in_work" | "done" | "rejected";
  note: string;
  handledBy: string;
  handledAt: string | null;
  tenantId: string | null;
}

export interface AdminRequests {
  open: number;
  rows: ContactRequestRow[];
}

const STATUS: Record<ContactRequestRow["status"], { label: string; tone: "overdue" | "installment" | "sold" | "neutral" }> = {
  new: { label: "Новая", tone: "overdue" },
  in_work: { label: "В работе", tone: "installment" },
  done: { label: "Подключена", tone: "sold" },
  rejected: { label: "Отказ", tone: "neutral" },
};

const timeFormat = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Dushanbe", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const small = "h-11 px-2 text-[12px] md:h-7";
const digits = (value: string) => value.replace(/\D/g, "");

/**
 * Заявки «Связаться с менеджером». Менеджер звонит, ставит «В работе», пишет заметку; когда договорились —
 * «Подключить» открывает создание компании с данными из заявки, и заявка закрывается сама.
 */
export function RequestsModal({ onClose, onCount, onConnect }: { onClose: () => void; onCount: (open: number) => void; onConnect: (row: ContactRequestRow) => void }) {
  const [data, setData] = useState<AdminRequests | null>(null);
  const [error, setError] = useState("");
  const [scope, setScope] = useState<"open" | "all">("open");
  const [editing, setEditing] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await apiGet<AdminRequests>("/admin/requests");
      setData(next);
      onCount(next.open);
    } catch (reason) {
      setError(reasonOf(reason));
    }
  }, [onCount]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(() => (data?.rows ?? []).filter((row) => scope === "all" || row.status === "new" || row.status === "in_work"), [data, scope]);

  async function update(id: string, change: { status?: string; note?: string }) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await apiPatch(`/admin/requests/${encodeURIComponent(id)}`, change);
      setEditing(null);
      await load();
    } catch (reason) {
      setError(reasonOf(reason));
    }
    setBusy(false);
  }

  return (
    <Modal open title="Заявки на подключение" onClose={onClose} footer={<Button onClick={onClose}>Готово</Button>}>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <SelectField label="Показать" className="w-48" value={scope} onChange={(event) => setScope(event.target.value as "open" | "all")}>
            <option value="open">Новые и в работе</option>
            <option value="all">Все</option>
          </SelectField>
          <p className="text-[12px] leading-4 text-muted">Уведомления в Telegram ещё не подключены — заявки видны здесь.</p>
        </div>
        {data === null && !error ? <p className="text-[13px] text-secondary" role="status">Загружаю…</p> : null}
        {data && rows.length === 0 ? <p className="text-[13px] text-secondary" role="status">{scope === "open" ? "Открытых заявок нет." : "Заявок пока нет."}</p> : null}
        <ul className="grid">
          {rows.map((row) => (
            <li key={row.id} className="grid gap-1 border-b border-line py-3 last:border-b-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={STATUS[row.status].tone}>{STATUS[row.status].label}</Badge>
                <span className="text-[13px] font-medium text-ink">{row.company || "Без компании"}</span>
                <span className="num text-[12px] text-muted">{timeFormat.format(new Date(row.createdAt))}</span>
              </div>
              <p className="text-[13px] leading-5 text-ink">
                {row.name} ·{" "}
                <a className="num whitespace-nowrap text-navy hover:text-navy-hover" href={`tel:+${digits(row.phone)}`}>
                  {row.phone}
                </a>
                {row.email ? (
                  <>
                    {" "}
                    ·{" "}
                    <a className="text-navy hover:text-navy-hover" href={`mailto:${row.email}`}>
                      {row.email}
                    </a>
                  </>
                ) : null}
              </p>
              {row.comment ? <p className="whitespace-pre-wrap break-words text-[12px] leading-4 text-secondary">{row.comment}</p> : null}
              {row.note && editing !== row.id ? (
                <p className="break-words text-[12px] leading-4 text-secondary">
                  <span className="text-muted">Заметка:</span> {row.note}
                </p>
              ) : null}
              {row.handledBy ? <p className="text-[12px] leading-4 text-muted">Последним менял: {row.handledBy}</p> : null}
              {editing === row.id ? (
                <div className="mt-1 grid gap-2">
                  <TextArea label="Заметка" rows={2} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Позвонил, договорились на демонстрацию в четверг" />
                  <div className="flex gap-2">
                    <Button className={small} variant="primary" disabled={busy} onClick={() => void update(row.id, { note })}>
                      Сохранить
                    </Button>
                    <Button className={small} disabled={busy} onClick={() => setEditing(null)}>
                      Отмена
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-1 flex flex-wrap gap-2">
                  {row.status === "new" ? (
                    <Button className={small} disabled={busy} onClick={() => void update(row.id, { status: "in_work" })}>
                      Взять в работу
                    </Button>
                  ) : null}
                  {row.status === "new" || row.status === "in_work" ? (
                    <>
                      <Button className={small} variant="primary" disabled={busy} onClick={() => onConnect(row)}>
                        Подключить
                      </Button>
                      <Button className={small} disabled={busy} onClick={() => void update(row.id, { status: "rejected" })}>
                        Отказ
                      </Button>
                    </>
                  ) : row.status === "rejected" ? (
                    <Button className={small} disabled={busy} onClick={() => void update(row.id, { status: "in_work" })}>
                      Вернуть в работу
                    </Button>
                  ) : null}
                  <Button
                    className={small}
                    disabled={busy}
                    onClick={() => {
                      setEditing(row.id);
                      setNote(row.note);
                    }}
                  >
                    {row.note ? "Изменить заметку" : "Заметка"}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {error ? <Alert>{error}</Alert> : null}
      </div>
    </Modal>
  );
}

export interface CreatedCompany {
  tenantId: string;
  mailSent: boolean;
  devCode?: string;
}

/** Новая компания и её директор. Директор получит письмо с кодом и сам задаст пароль на /crm/invite. */
export function NewCompanyModal({
  from,
  onClose,
  onCreated,
}: {
  from: ContactRequestRow | null;
  onClose: () => void;
  onCreated: (created: CreatedCompany, email: string) => void;
}) {
  const [company, setCompany] = useState(from?.company ?? "");
  const [city, setCity] = useState("Душанбе");
  const [directorName, setDirectorName] = useState(from?.name ?? "");
  const [directorEmail, setDirectorEmail] = useState(from?.email ?? "");
  const [errors, setErrors] = useState<{ company?: string; directorName?: string; directorEmail?: string }>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    if (busy) return;
    const found: typeof errors = {};
    if (!company.trim()) found.company = "Укажите название компании";
    if (!directorName.trim()) found.directorName = "Укажите имя директора";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(directorEmail.trim())) found.directorEmail = "На эту почту придёт письмо со входом";
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setError("");
    try {
      const created = await apiPost<CreatedCompany>("/admin/tenants", {
        company: company.trim(),
        city: city.trim(),
        directorName: directorName.trim(),
        directorEmail: directorEmail.trim(),
        ...(from ? { requestId: from.id } : {}),
      });
      onCreated(created, directorEmail.trim().toLowerCase());
    } catch (reason) {
      setError(reasonOf(reason));
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="Новая компания"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            {busy ? "Создаю…" : "Создать и отправить письмо"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        {from ? (
          <p className="text-[12px] leading-4 text-secondary">
            По заявке: {from.name}, <span className="num">{from.phone}</span>. После создания заявка закроется как «Подключена».
          </p>
        ) : null}
        <div className="grid gap-3 md:grid-cols-2">
          <TextField label="Компания" value={company} error={errors.company} onChange={(event) => setCompany(event.target.value)} placeholder="ООО «Дом»" />
          <TextField label="Город" value={city} onChange={(event) => setCity(event.target.value)} />
          <TextField label="Директор" value={directorName} error={errors.directorName} onChange={(event) => setDirectorName(event.target.value)} placeholder="Имя и фамилия" />
          <TextField
            label="Почта директора"
            type="email"
            value={directorEmail}
            error={errors.directorEmail}
            onChange={(event) => setDirectorEmail(event.target.value)}
            placeholder="director@company.tj"
          />
        </div>
        <p className="text-[12px] leading-4 text-secondary">
          Компания начнёт с пробной лицензии: все пакеты, 3 места, 14 дней. Сразу после создания откроется окно лицензии — поставьте купленные пакеты,
          места и срок. Директору уйдёт письмо с кодом на 3 дня: он откроет /crm/invite и задаст пароль.
        </p>
        {error ? <Alert>{error}</Alert> : null}
      </div>
    </Modal>
  );
}
