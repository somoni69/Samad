"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { addLicenceDays, addLicenceMonths, formatDate, formatDateTime, licenceDaysLeft, licenceToday, PACKAGES, type PackageId } from "@wedom/shared";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  DataTable,
  focusFirstInvalid,
  Modal,
  NumberField,
  PageHeader,
  Switch,
  TextField,
  type DataColumn,
} from "@wedom/ui";
import { Wordmark } from "@/components/brand/wordmark";
import { ApiError, apiGet, apiPatch, apiPost, reasonOf } from "@/lib/api-client";
import { parseDecimal } from "@/features/directories/parse";
import { AdminsModal, MyAccessModal, type AdminMe } from "./accounts";
import { ErrorsModal, type AdminErrors } from "./errors";
import { JournalModal } from "./journal";
import { NewCompanyModal, RequestsModal, type AdminRequests, type ContactRequestRow } from "./requests";

interface TenantRow {
  id: string;
  name: string;
  inn: string;
  city: string;
  status: string;
  tariffPerUnit: number;
  minAnnualFee: number;
  packages: PackageId[];
  seatLimit: number | null;
  paidUntil: string | null;
  licenceSet: boolean;
  seatsUsed: number;
  users: number;
  employees: number;
  projects: number;
  units: number;
  director: string | null;
  /** False while the director connected by Samad has not set a password from the letter yet. */
  directorReady: boolean;
  registeredAt: string | null;
  lastSeenAt: string | null;
}

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; rows: TenantRow[] };

const blocked = (row: TenantRow) => row.status === "blocked";
const expired = (row: TenantRow) => (licenceDaysLeft(row) ?? 0) < 0;

function accessText(row: TenantRow): string {
  if (blocked(row)) return "Приостановлен";
  if (expired(row)) return "Срок истёк";
  return row.licenceSet ? "Открыт" : "Без лицензии";
}

function paidText(row: TenantRow): string {
  return row.paidUntil ? formatDate(row.paidUntil) : "без срока";
}

function seatsText(row: TenantRow): string {
  return row.seatLimit === null ? `${row.seatsUsed} · без лимита` : `${row.seatsUsed} из ${row.seatLimit}`;
}

/**
 * Admin panel of Samad: every customer company with its packages, seats, status and prices.
 * It has its own entrance (/crm/admin/login: password and an authenticator code): a customer's CRM session does not open it.
 * The owner (ADMIN_EMAIL on the API) also manages Samad's other administrators here.
 */
export default function AdminPage() {
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<TenantRow | null>(null);
  const [note, setNote] = useState("");
  const [me, setMe] = useState<AdminMe | null>(null);
  const [panel, setPanel] = useState<"admins" | "access" | "errors" | "journal" | "requests" | null>(null);
  const [openErrors, setOpenErrors] = useState(0);
  const [openRequests, setOpenRequests] = useState(0);
  // null: closed; "blank": a company without a request; a row: connecting that request.
  const [creating, setCreating] = useState<ContactRequestRow | "blank" | null>(null);
  const [inviteBusy, setInviteBusy] = useState<string | null>(null);

  useEffect(() => {
    apiGet<AdminMe>("/admin/auth/me")
      .then(setMe)
      .catch(() => undefined);
    apiGet<AdminErrors>("/admin/errors")
      .then((errors) => setOpenErrors(errors.open))
      .catch(() => undefined);
    apiGet<AdminRequests>("/admin/requests")
      .then((requests) => setOpenRequests(requests.open))
      .catch(() => undefined);
  }, []);

  const fetchRows = useCallback(async () => {
    try {
      setLoad({ state: "ready", rows: await apiGet<TenantRow[]>("/admin/tenants") });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace("/crm/admin/login");
        return;
      }
      setLoad({ state: "error", message: reasonOf(error) });
    }
  }, [router]);

  useEffect(() => {
    void fetchRows();
  }, [fetchRows]);

  const rows = useMemo(() => {
    if (load.state !== "ready") return [];
    const needle = query.trim().toLocaleLowerCase("ru");
    if (!needle) return load.rows;
    return load.rows.filter((row) => `${row.name} ${row.inn} ${row.city} ${row.director ?? ""}`.toLocaleLowerCase("ru").includes(needle));
  }, [load, query]);

  const columns: DataColumn<TenantRow>[] = [
    {
      id: "name",
      header: "Компания",
      pin: true,
      sortValue: (row) => row.name,
      cell: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-ink">{row.name}</span>
          <span className="truncate text-[12px] text-muted">
            {row.director ?? "нет директора"}
            {row.director && !row.directorReady ? <span className="text-bad-ink"> · ждёт пароль</span> : null}
          </span>
        </span>
      ),
      exportValue: (row) => row.name,
    },
    {
      id: "status",
      header: "Доступ",
      sortValue: (row) => row.status,
      cell: (row) => <Badge tone={blocked(row) || expired(row) ? "overdue" : row.licenceSet ? "sold" : undefined}>{accessText(row)}</Badge>,
      exportValue: accessText,
    },
    {
      id: "paidUntil",
      header: "Оплачено до",
      numeric: true,
      // Companies without an end date go last: the ones about to run out are what the admin looks for.
      sortValue: (row) => row.paidUntil ?? "9999-12-31",
      cell: (row) => {
        const left = licenceDaysLeft(row);
        return (
          <span className={left !== null && left <= 7 ? "text-bad-ink" : row.paidUntil ? undefined : "text-muted"} title={left !== null && left >= 0 ? `Осталось дней: ${left}` : undefined}>
            {paidText(row)}
          </span>
        );
      },
      exportValue: paidText,
    },
    {
      id: "packages",
      header: "Пакеты",
      wrap: true,
      sortValue: (row) => row.packages.length,
      cell: (row) => (
        <span className="flex flex-wrap gap-1">
          {row.packages.length === 0 ? <span className="text-muted">только база</span> : null}
          {PACKAGES.filter((item) => row.packages.includes(item.id)).map((item) => (
            <Badge key={item.id} tone="installment">
              {item.title}
            </Badge>
          ))}
        </span>
      ),
      exportValue: (row) => PACKAGES.filter((item) => row.packages.includes(item.id)).map((item) => item.title).join(", ") || "только база",
    },
    {
      id: "seats",
      header: "Места",
      numeric: true,
      sortValue: (row) => row.seatsUsed,
      cell: (row) => (
        <span className={row.seatLimit !== null && row.seatsUsed > row.seatLimit ? "text-bad-ink" : undefined} title="Активные учётные записи из разрешённых">
          {seatsText(row)}
        </span>
      ),
      exportValue: seatsText,
    },
    { id: "projects", header: "ЖК", numeric: true, sortValue: (row) => row.projects, cell: (row) => row.projects, hideByDefault: true },
    { id: "units", header: "Помещений", numeric: true, sortValue: (row) => row.units, cell: (row) => row.units },
    {
      id: "lastSeen",
      header: "Последний вход",
      numeric: true,
      sortValue: (row) => (row.lastSeenAt ? -Date.parse(row.lastSeenAt) : 0),
      cell: (row) => (row.lastSeenAt ? formatDateTime(row.lastSeenAt) : "—"),
    },
    {
      id: "registered",
      header: "С нами с",
      numeric: true,
      hideByDefault: true,
      sortValue: (row) => row.registeredAt ?? "",
      cell: (row) => (row.registeredAt ? formatDate(row.registeredAt.slice(0, 10)) : "—"),
    },
    {
      id: "actions",
      header: "",
      cell: (row) => (
        <span className="inline-flex gap-2">
          {row.director && !row.directorReady ? (
            <Button className="h-11 px-2 text-[12px] md:h-7" disabled={inviteBusy !== null} onClick={() => void resendInvite(row)} title="Новое письмо с кодом директору; прежний код перестанет работать">
              {inviteBusy === row.id ? "Отправляю…" : "Письмо ещё раз"}
            </Button>
          ) : null}
          <Button className="h-11 px-2 text-[12px] md:h-7" onClick={() => setEditing(row)}>
            Изменить
          </Button>
        </span>
      ),
    },
  ];

  async function resendInvite(row: TenantRow) {
    if (inviteBusy) return;
    setInviteBusy(row.id);
    try {
      const sent = await apiPost<{ email: string; devCode?: string }>(`/admin/tenants/${encodeURIComponent(row.id)}/invite`, {});
      setNote(`Письмо с новым кодом ушло на ${sent.email}.${sent.devCode ? ` Код (локальный стенд): ${sent.devCode}` : ""}`);
    } catch (reason) {
      setNote(reasonOf(reason));
    }
    setInviteBusy(null);
  }

  return (
    <div className="min-h-screen bg-canvas">
      <header className="flex h-14 items-center justify-between gap-3 border-b border-line bg-surface px-4 md:px-8">
        <div className="flex items-center gap-3">
          <Wordmark size={22} />
          <span className="text-[13px] font-medium text-secondary">Админ-панель</span>
        </div>
        <div className="flex items-center gap-2">
          {me ? (
            <Button className="h-9 px-3 text-[13px]" onClick={() => setPanel("requests")}>
              Заявки{openRequests > 0 ? <span className="num ml-1 text-bad-ink">{openRequests}</span> : null}
            </Button>
          ) : null}
          {me ? (
            <Button className="h-9 px-3 text-[13px]" onClick={() => setPanel("errors")}>
              Ошибки{openErrors > 0 ? <span className="num ml-1 text-bad-ink">{openErrors}</span> : null}
            </Button>
          ) : null}
          {me ? (
            <Button className="h-9 px-3 text-[13px]" onClick={() => setPanel("journal")}>
              Журнал
            </Button>
          ) : null}
          {me?.owner ? (
            <Button className="h-9 px-3 text-[13px]" onClick={() => setPanel("admins")}>
              Администраторы
            </Button>
          ) : null}
          {me ? (
            <Button className="h-9 px-3 text-[13px]" onClick={() => setPanel("access")} title={me.email}>
              Мой вход
            </Button>
          ) : null}
          <Button
            className="h-9 px-3 text-[13px]"
            onClick={() => {
              void apiPost("/admin/auth/logout", {}).finally(() => router.replace("/crm/admin/login"));
            }}
          >
            Выйти
          </Button>
        </div>
      </header>
      <main id="workspace" className="mx-auto w-full max-w-[1400px] px-4 py-6 md:px-8">
        <PageHeader
          title="Компании и лицензии"
          actions={
            me ? (
              <Button variant="primary" onClick={() => setCreating("blank")}>
                Новая компания
              </Button>
            ) : null
          }
        />
        {load.state === "loading" ? <p className="text-[13px] text-secondary" role="status">Загружаю компании…</p> : null}
        {load.state === "error" ? (
          <div className="grid max-w-xl gap-3">
            <Alert>{load.message}</Alert>
            <Button onClick={() => void fetchRows()} className="w-fit">
              Повторить
            </Button>
          </div>
        ) : null}
        {load.state === "ready" ? (
          <>
            {note ? (
              <p className="mb-3 text-[13px] text-secondary" role="status">
                {note}
              </p>
            ) : null}
            <DataTable
              label="Компании"
              rows={rows}
              columns={columns}
              getRowId={(row) => row.id}
              empty="Компаний нет"
              search={false}
              exportName="samad-companies"
              compactTools
              toolbar={<TextField className="w-full md:w-80" aria-label="Поиск компании" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="название, ИНН, город или почта директора" />}
            />
          </>
        ) : null}
      </main>
      {panel === "errors" ? <ErrorsModal onClose={() => setPanel(null)} onCount={setOpenErrors} /> : null}
      {panel === "journal" ? <JournalModal onClose={() => setPanel(null)} /> : null}
      {panel === "requests" ? (
        <RequestsModal
          onClose={() => setPanel(null)}
          onCount={setOpenRequests}
          onConnect={(row) => {
            setPanel(null);
            setCreating(row);
          }}
        />
      ) : null}
      {creating ? (
        <NewCompanyModal
          from={creating === "blank" ? null : creating}
          onClose={() => setCreating(null)}
          onCreated={async (created, email) => {
            setCreating(null);
            const fresh = await apiGet<TenantRow[]>("/admin/tenants").catch(() => null);
            if (fresh) setLoad({ state: "ready", rows: fresh });
            if (creating !== "blank") setOpenRequests((count) => Math.max(0, count - 1));
            setNote(
              created.mailSent
                ? `Компания создана, письмо со входом ушло на ${email}.${created.devCode ? ` Код (локальный стенд): ${created.devCode}` : ""} Поставьте пакеты, места и срок.`
                : `Компания создана, но письмо на ${email} не ушло. Нажмите «Письмо ещё раз» в строке компании.`,
            );
            // Сразу окно лицензии: пробная лицензия — только начало, купленное ставится сейчас.
            const row = fresh?.find((item) => item.id === created.tenantId);
            if (row) setEditing(row);
          }}
        />
      ) : null}
      {panel === "admins" ? <AdminsModal onClose={() => setPanel(null)} /> : null}
      {panel === "access" && me ? <MyAccessModal me={me} onClose={() => setPanel(null)} onSignedOut={() => router.replace("/crm/admin/login")} /> : null}
      {editing ? (
        <LicenceModal
          row={editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setLoad((current) => (current.state === "ready" ? { state: "ready", rows: current.rows.map((row) => (row.id === saved.id ? saved : row)) } : current));
            setNote(`Сохранено: ${saved.name}. Сервер применяет сразу; меню у сотрудников компании обновится при следующем открытии CRM.`);
            setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}

function LicenceModal({ row, onClose, onSaved }: { row: TenantRow; onClose: () => void; onSaved: (row: TenantRow) => void }) {
  const [packages, setPackages] = useState<PackageId[]>(row.packages);
  const [unlimited, setUnlimited] = useState(row.seatLimit === null);
  const [seats, setSeats] = useState(row.seatLimit === null ? String(Math.max(row.seatsUsed, 1)) : String(row.seatLimit));
  const [open, setOpen] = useState(!blocked(row));
  const [paidUntil, setPaidUntil] = useState(row.paidUntil ?? "");
  const [tariff, setTariff] = useState(String(row.tariffPerUnit));
  const [minFee, setMinFee] = useState(String(row.minAnnualFee));
  const [errors, setErrors] = useState<{ seats?: string; tariff?: string; minFee?: string }>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const seatValue = Number(seats);
  const overLimit = !unlimited && Number.isInteger(seatValue) && seatValue < row.seatsUsed;

  async function save() {
    if (saving) return;
    const found: typeof errors = {};
    if (!unlimited && (!Number.isInteger(seatValue) || seatValue < 1)) found.seats = "Целое число, не меньше 1";
    const tariffValue = parseDecimal(tariff);
    const feeValue = parseDecimal(minFee);
    if (tariffValue === null || tariffValue < 0) found.tariff = "Число, ноль или больше";
    if (feeValue === null || feeValue < 0) found.minFee = "Число, ноль или больше";
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirstInvalid();
      return;
    }
    setSaving(true);
    setError("");
    try {
      const saved = await apiPatch<TenantRow>(`/admin/tenants/${encodeURIComponent(row.id)}`, {
        packages,
        seatLimit: unlimited ? null : seatValue,
        paidUntil: paidUntil || null,
        status: open ? "active" : "blocked",
        tariffPerUnit: tariffValue,
        minAnnualFee: feeValue,
      });
      onSaved(saved);
    } catch (reason) {
      setError(reasonOf(reason));
      setSaving(false);
    }
  }

  // Extending counts from the paid date while it is still ahead, and from today once it has passed.
  const today = licenceToday();
  const extendFrom = paidUntil && paidUntil > today ? paidUntil : today;
  const paidLeft = licenceDaysLeft({ paidUntil: paidUntil || null });

  const toggle = (id: PackageId, on: boolean) => setPackages((current) => (on ? [...current, id] : current.filter((item) => item !== id)));

  return (
    <Modal
      open
      title={row.name}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={saving}>
            Отмена
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving}>
            {saving ? "Сохраняю…" : "Сохранить"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <section>
          <h3 className="wedom-group-title">Пакеты</h3>
          <p className="mt-1 text-[12px] leading-4 text-secondary">Главная, справочники и система входят всегда.</p>
          <div className="mt-2 grid gap-2">
            {PACKAGES.map((item) => (
              <Checkbox
                key={item.id}
                checked={packages.includes(item.id)}
                onChange={(on) => toggle(item.id, on)}
                label={
                  <span className="flex flex-col">
                    <span className="font-medium">{item.title}</span>
                    <span className="text-[12px] text-muted">{item.summary}</span>
                  </span>
                }
              />
            ))}
          </div>
        </section>
        <section className="grid gap-2">
          <h3 className="wedom-group-title">Сотрудники</h3>
          <Switch checked={unlimited} onChange={setUnlimited} label="Без ограничения" />
          {unlimited ? null : (
            <NumberField
              label="Мест (активных учётных записей)"
              value={seats}
              error={errors.seats}
              onChange={(event) => {
                setSeats(event.target.value);
                setErrors((prev) => ({ ...prev, seats: undefined }));
              }}
              hint={`Сейчас занято: ${row.seatsUsed}`}
            />
          )}
          {overLimit ? (
            <p className="text-[12px] leading-4 text-secondary">
              Занято больше, чем новый лимит: никого не отключим, но новых сотрудников компания добавить не сможет.
            </p>
          ) : null}
        </section>
        <section className="grid gap-2">
          <h3 className="wedom-group-title">Срок</h3>
          <TextField
            type="date"
            label="Оплачено до (включительно)"
            value={paidUntil}
            onChange={(event) => setPaidUntil(event.target.value)}
            hint={
              paidLeft === null
                ? "Без срока: доступ не закроется сам"
                : paidLeft < 0
                  ? "Срок истёк: никто из компании не войдёт"
                  : `Осталось дней: ${paidLeft}. На следующий день вход закроется сам`
            }
          />
          <div className="flex flex-wrap gap-2">
            <Button className="h-11 px-2 text-[12px] md:h-7" onClick={() => setPaidUntil(addLicenceDays(extendFrom, 14))}>
              +14 дней
            </Button>
            <Button className="h-11 px-2 text-[12px] md:h-7" onClick={() => setPaidUntil(addLicenceMonths(extendFrom, 1))}>
              +1 месяц
            </Button>
            <Button className="h-11 px-2 text-[12px] md:h-7" onClick={() => setPaidUntil(addLicenceMonths(extendFrom, 12))}>
              +1 год
            </Button>
            <Button className="h-11 px-2 text-[12px] md:h-7" onClick={() => setPaidUntil("")} disabled={!paidUntil}>
              Без срока
            </Button>
          </div>
        </section>
        <section className="grid gap-2">
          <h3 className="wedom-group-title">Доступ</h3>
          <Switch checked={open} onChange={setOpen} label={open ? "Открыт" : "Приостановлен — никто из компании не войдёт"} />
        </section>
        <section className="grid gap-2 sm:grid-cols-2">
          <NumberField
            label="Тариф за квартиру в год, TJS"
            value={tariff}
            error={errors.tariff}
            onChange={(event) => {
              setTariff(event.target.value);
              setErrors((prev) => ({ ...prev, tariff: undefined }));
            }}
          />
          <NumberField
            label="Минимальный пакет в год, TJS"
            value={minFee}
            error={errors.minFee}
            onChange={(event) => {
              setMinFee(event.target.value);
              setErrors((prev) => ({ ...prev, minFee: undefined }));
            }}
          />
        </section>
        {error ? <Alert>{error}</Alert> : null}
      </div>
    </Modal>
  );
}
