"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ActionMenu, Alert, Badge, Button, DataTable, Modal, PageHeader, Tabs, TextArea, TextField, type DataColumn } from "@wedom/ui";
import { formatPhoneKey, phoneKey } from "@wedom/shared";
import { announceDone } from "@/lib/action-feedback";
import { apiGet, apiPatch, apiPost, reasonOf } from "@/lib/api-client";
import { useAdmin, useAdminGuard } from "./admin-shell";
import { RequestsBoard } from "./requests-board";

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

// Время по Душанбе, как и сроки лицензий, а не по UTC сервера.
const timeFormat = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Dushanbe", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
// В строке — без года: заявки свежие, а колонка узкая; полная дата в подсказке и в выгрузке.
const shortFormat = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Dushanbe", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const rowButton = "h-11 px-2 text-[12px] md:h-7";
const digits = (value: string) => value.replace(/\D/g, "");

type View = "open" | "new" | "in_work" | "done" | "rejected" | "all";
type Layout = "board" | "list";
const LAYOUT_KEY = "samad.admin.requests.layout";

/**
 * Заявки «Связаться с менеджером». Менеджер звонит и берёт заявку в работу, пишет заметку; когда договорились —
 * «Подключить» создаёт компанию с данными из заявки, заявка закрывается сама, а на странице компаний открывается лицензия.
 */
export function RequestsScreen() {
  const router = useRouter();
  const guard = useAdminGuard();
  const { refreshCounts, me } = useAdmin();
  // Менеджер подключает компанию, а лицензию после него настраивает администратор.
  const manager = me.role === "manager";
  const [data, setData] = useState<AdminRequests | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>("open");
  const [noteFor, setNoteFor] = useState<ContactRequestRow | null>(null);
  const [connecting, setConnecting] = useState<ContactRequestRow | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [layout, setLayout] = useState<Layout>("board");

  // Выбор вида помнится в браузере; читается после монтирования, чтобы не разойтись со статическим HTML.
  useEffect(() => {
    try {
      if (localStorage.getItem(LAYOUT_KEY) === "list") setLayout("list");
    } catch {
      /* storage is optional */
    }
  }, []);

  function chooseLayout(next: Layout) {
    setLayout(next);
    try {
      localStorage.setItem(LAYOUT_KEY, next);
    } catch {
      /* storage is optional */
    }
  }

  const load = useCallback(async () => {
    try {
      setData(await apiGet<AdminRequests>("/admin/requests"));
      setError("");
    } catch (reason) {
      if (!guard(reason)) setError(reasonOf(reason));
    }
  }, [guard]);

  useEffect(() => {
    void load();
  }, [load]);

  const all = data?.rows ?? [];
  const count = (status: ContactRequestRow["status"]) => all.filter((row) => row.status === status).length;
  const rows = useMemo(
    () => all.filter((row) => (view === "all" ? true : view === "open" ? row.status === "new" || row.status === "in_work" : row.status === view)),
    [all, view],
  );

  async function update(row: ContactRequestRow, change: { status?: ContactRequestRow["status"]; note?: string }, done: string) {
    if (busy) return;
    setBusy(row.id);
    try {
      await apiPatch(`/admin/requests/${encodeURIComponent(row.id)}`, change);
      announceDone(done);
      setNoteFor(null);
      await load();
      refreshCounts();
    } catch (reason) {
      if (!guard(reason)) setError(reasonOf(reason));
    }
    setBusy(null);
  }

  function rowActions(row: ContactRequestRow) {
    const disabled = busy !== null;
    const open = row.status === "new" || row.status === "in_work";
    const main =
      row.status === "new" ? (
        <Button className={rowButton} disabled={disabled} onClick={() => void update(row, { status: "in_work" }, "Заявка в работе")}>
          В работу
        </Button>
      ) : row.status === "in_work" ? (
        <Button className={rowButton} variant="primary" disabled={disabled} onClick={() => setConnecting(row)}>
          Подключить
        </Button>
      ) : row.status === "rejected" ? (
        <Button className={rowButton} disabled={disabled} onClick={() => void update(row, { status: "in_work" }, "Заявка снова в работе")}>
          Вернуть
        </Button>
      ) : row.tenantId && !manager ? (
        <Button className={rowButton} onClick={() => router.push(`/crm/admin?licence=${encodeURIComponent(row.tenantId!)}`)}>
          Компания
        </Button>
      ) : null;
    return (
      <span className="inline-flex items-center gap-1">
        {main}
        <ActionMenu
          className={rowButton}
          items={[
            ...(row.status === "new" ? [{ label: "Подключить", disabled, onSelect: () => setConnecting(row) }] : []),
            { label: row.note ? "Изменить заметку" : "Заметка", disabled, onSelect: () => setNoteFor(row) },
            ...(open ? [{ label: "Отказ", tone: "danger" as const, disabled, onSelect: () => void update(row, { status: "rejected" }, "Заявка закрыта как отказ") }] : []),
          ]}
        />
      </span>
    );
  }

  /** Перенос на доске: «Подключены» — через окно создания компании, остальное — сменой статуса. */
  function move(row: ContactRequestRow, status: ContactRequestRow["status"]) {
    if (status === "done") setConnecting(row);
    else void update(row, { status }, status === "in_work" ? "Заявка в работе" : status === "rejected" ? "Заявка закрыта как отказ" : "Заявка снова новая");
  }

  const columns: DataColumn<ContactRequestRow>[] = [
    {
      id: "status",
      header: "Статус",
      card: "value",
      width: "112px",
      sortValue: (row) => ["new", "in_work", "done", "rejected"].indexOf(row.status),
      exportValue: (row) => STATUS[row.status].label,
      cell: (row) => <Badge tone={STATUS[row.status].tone}>{STATUS[row.status].label}</Badge>,
    },
    {
      id: "createdAt",
      header: "Поступила",
      numeric: true,
      card: "detail",
      sortValue: (row) => -Date.parse(row.createdAt),
      exportValue: (row) => timeFormat.format(new Date(row.createdAt)),
      cell: (row) => (
        <span className="whitespace-nowrap" title={timeFormat.format(new Date(row.createdAt))}>
          {shortFormat.format(new Date(row.createdAt))}
        </span>
      ),
    },
    {
      id: "company",
      header: "Компания",
      pin: true,
      card: "title",
      sortValue: (row) => row.company,
      exportValue: (row) => row.company,
      cell: (row) => (row.company ? <span className="font-medium text-ink">{row.company}</span> : <span className="text-muted">не указана</span>),
    },
    {
      id: "contact",
      header: "Контакт",
      card: "sub",
      sortValue: (row) => row.name,
      exportValue: (row) => [row.name, row.phone, row.email].filter(Boolean).join(", "),
      cell: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-ink">{row.name}</span>
          <a className="num truncate whitespace-nowrap text-[12px] text-navy hover:text-navy-hover" href={`tel:+${digits(row.phone)}`}>
            {row.phone}
          </a>
          {row.email ? (
            <a className="max-w-52 truncate text-[12px] text-navy hover:text-navy-hover" href={`mailto:${row.email}`} title={row.email}>
              {row.email}
            </a>
          ) : null}
        </span>
      ),
    },
    {
      id: "comment",
      header: "Комментарий",
      wrap: true,
      exportValue: (row) => row.comment,
      cell: (row) =>
        row.comment ? (
          <span className="line-clamp-2 max-w-60 text-secondary" title={row.comment}>
            {row.comment}
          </span>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      id: "note",
      header: "Заметка менеджера",
      wrap: true,
      exportValue: (row) => row.note,
      cell: (row) =>
        row.note ? (
          <span className="line-clamp-2 max-w-48 text-secondary" title={`${row.note}${row.handledBy ? ` — ${row.handledBy}` : ""}`}>
            {row.note}
          </span>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    { id: "handledBy", header: "Менял", hideByDefault: true, sortValue: (row) => row.handledBy, cell: (row) => row.handledBy || "—" },
    { id: "source", header: "Страница", hideByDefault: true, sortValue: (row) => row.source, cell: (row) => row.source || "—" },
    {
      id: "actions",
      header: "",
      card: "actions",
      cell: (row) => rowActions(row),
    },
  ];

  return (
    <>
      <PageHeader title="Заявки на подключение" />
      <div className="page-controls mb-4 justify-between gap-y-2">
        {layout === "list" ? (
          <Tabs
            className="!mb-0"
            variant="segmented"
            label="Заявки"
            value={view}
            onChange={(id) => setView(id as View)}
            tabs={[
              { id: "open", label: "Открытые", count: count("new") + count("in_work") },
              { id: "new", label: "Новые", count: count("new") },
              { id: "in_work", label: "В работе", count: count("in_work") },
              { id: "done", label: "Подключены", count: count("done") },
              { id: "rejected", label: "Отказ", count: count("rejected") },
              { id: "all", label: "Все", count: all.length },
            ]}
          />
        ) : (
          <span />
        )}
        <Tabs
          className="!mb-0"
          variant="segmented"
          label="Вид"
          value={layout}
          onChange={(id) => chooseLayout(id as Layout)}
          tabs={[
            { id: "board", label: "Доска" },
            { id: "list", label: "Список" },
          ]}
        />
      </div>
      {error ? (
        <div className="mb-3">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      {data === null && !error ? (
        <p className="text-[13px] text-secondary" role="status">
          Загружаю заявки…
        </p>
      ) : null}
      {data && layout === "board" ? <RequestsBoard rows={all} disabled={busy !== null} actions={rowActions} onMove={move} /> : null}
      {data && layout === "list" ? (
        <DataTable
          label="Заявки"
          rows={rows}
          columns={columns}
          getRowId={(row) => row.id}
          empty={view === "open" ? "Открытых заявок нет. Новые приходят с формы /crm/contact." : "Заявок нет"}
          exportName="samad-requests"
          compactTools
        />
      ) : null}
      {noteFor ? <NoteModal row={noteFor} busy={busy !== null} onClose={() => setNoteFor(null)} onSave={(note) => void update(noteFor, { note }, "Заметка сохранена")} /> : null}
      {connecting ? (
        <NewCompanyModal
          from={connecting}
          onClose={() => setConnecting(null)}
          onCreated={(created, email) => {
            setConnecting(null);
            announceDone(createdText(created, email));
            refreshCounts();
            void load();
            // Пробная лицензия — только начало: на странице компаний сразу откроется окно лицензии.
            if (!manager) router.push(`/crm/admin?licence=${encodeURIComponent(created.tenantId)}`);
          }}
        />
      ) : null}
    </>
  );
}

function NoteModal({ row, busy, onClose, onSave }: { row: ContactRequestRow; busy: boolean; onClose: () => void; onSave: (note: string) => void }) {
  const [note, setNote] = useState(row.note);
  return (
    <Modal
      open
      title={`Заметка: ${row.company || row.name}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" disabled={busy || note.trim() === row.note} onClick={() => onSave(note.trim())}>
            Сохранить
          </Button>
        </>
      }
    >
      <TextArea label="Что договорились" rows={4} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Позвонил, встреча в четверг в 11:00" />
    </Modal>
  );
}

export interface CreatedCompany {
  tenantId: string;
  /** Показывается один раз: сервер хранит только хеш. */
  directorPassword: string;
}

/** Текст плашки после создания компании: как директор войдёт. */
export function createdText(_created: CreatedCompany, phone: string): string {
  return `Компания создана. Директор входит на /crm/login по номеру ${phone} и паролю`;
}

/**
 * Новая компания и её директор. Директор входит по телефону или почте и паролю, который окно показывает один раз
 * после создания; когда подключат SMS — и кодом из SMS.
 */
export function NewCompanyModal({
  from,
  onClose,
  onCreated,
}: {
  from: ContactRequestRow | null;
  onClose: () => void;
  onCreated: (created: CreatedCompany, phone: string) => void;
}) {
  const [company, setCompany] = useState(from?.company ?? "");
  const [city, setCity] = useState("Душанбе");
  const [directorName, setDirectorName] = useState(from?.name ?? "");
  const [directorEmail, setDirectorEmail] = useState(from?.email ?? "");
  const [directorPhone, setDirectorPhone] = useState(from?.phone ?? "+992 ");
  const [errors, setErrors] = useState<{ company?: string; directorName?: string; directorEmail?: string; directorPhone?: string }>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ result: CreatedCompany; phone: string; email: string } | null>(null);

  async function save() {
    if (busy || created) return;
    const found: typeof errors = {};
    if (!company.trim()) found.company = "Укажите название компании";
    if (!directorName.trim()) found.directorName = "Укажите имя директора";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(directorEmail.trim())) found.directorEmail = "Укажите почту директора";
    if (!phoneKey(directorPhone)) found.directorPhone = "+992 и 9 цифр: это логин директора";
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
        directorPhone: directorPhone.trim(),
        ...(from ? { requestId: from.id } : {}),
      });
      setCreated({ result: created, phone: formatPhoneKey(phoneKey(directorPhone) ?? ""), email: directorEmail.trim().toLowerCase() });
      setBusy(false);
    } catch (reason) {
      setError(reasonOf(reason));
      setBusy(false);
    }
  }

  if (created) {
    const finish = () => onCreated(created.result, created.phone);
    return (
      <Modal
        open
        title="Компания создана"
        onClose={finish}
        footer={
          <Button variant="primary" onClick={finish}>
            Готово
          </Button>
        }
      >
        <div className="grid gap-3">
          <div className="rounded-ctl border border-line bg-canvas px-3 py-2 text-[13px] leading-6 text-ink" role="status">
            <div>
              Вход: <span className="font-medium">/crm/login</span>, вкладка «По паролю»
            </div>
            <div>
              Логин: <span className="num font-medium">{created.phone}</span> или <span className="font-medium">{created.email}</span>
            </div>
            <div>
              Пароль: <span className="num select-all break-all font-medium">{created.result.directorPassword}</span>
            </div>
          </div>
          <p className="text-[12px] leading-4 text-secondary">
            Передайте пароль директору лично: больше он нигде не показывается. Сменить его директор может в меню профиля
            CRM, «Сменить пароль».
          </p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open
      title={from ? "Подключить по заявке" : "Новая компания"}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            {busy ? "Создаю…" : "Создать компанию"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        {from ? (
          <p className="text-[12px] leading-4 text-secondary">
            Заявка: {from.name}, <span className="num">{from.phone}</span>. После создания она закроется как «Подключена».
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
          <TextField
            label="Телефон директора"
            type="tel"
            inputMode="tel"
            value={directorPhone}
            error={errors.directorPhone}
            onChange={(event) => setDirectorPhone(event.target.value)}
            hint="Логин директора в CRM вместе с почтой"
          />
        </div>
        <p className="text-[12px] leading-4 text-secondary">
          Старт — пробная лицензия: все пакеты, 3 места, 14 дней; купленные пакеты и срок настраивает администратор. Пароль
          директора покажется один раз после создания.
        </p>
        {error ? <Alert>{error}</Alert> : null}
      </div>
    </Modal>
  );
}
