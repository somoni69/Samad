"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { addLicenceDays, addLicenceMonths, formatDate, licenceDaysLeft, licenceToday, PACKAGES, type PackageId } from "@wedom/shared";
import {
  ActionMenu,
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
import { apiGet, apiPatch, apiPost, reasonOf } from "@/lib/api-client";
import { parseDecimal } from "@/features/directories/parse";
import { announceDone } from "@/lib/action-feedback";
import { adminTime, adminTimeShort, useAdminGuard } from "../admin-shell";
import { NewCompanyModal, createdText } from "../requests";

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

/** Пакеты одной строкой: все четыре — одна плашка, а не четыре в столбик. */
function packagesText(row: TenantRow): string {
  if (row.packages.length === PACKAGES.length) return "Все пакеты";
  if (row.packages.length === 0) return "только база";
  return PACKAGES.filter((item) => row.packages.includes(item.id)).map((item) => item.title).join(", ");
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
  const guard = useAdminGuard();
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<TenantRow | null>(null);
  const [failure, setFailure] = useState("");
  const [creating, setCreating] = useState(false);
  const [inviteBusy, setInviteBusy] = useState<string | null>(null);

  const fetchRows = useCallback(async () => {
    try {
      const rows = await apiGet<TenantRow[]>("/admin/tenants");
      setLoad({ state: "ready", rows });
      return rows;
    } catch (error) {
      if (!guard(error)) setLoad({ state: "error", message: reasonOf(error) });
      return null;
    }
  }, [guard]);

  useEffect(() => {
    void fetchRows().then((rows) => {
      // Компания, только что подключённая со страницы «Заявки»: сразу окно её лицензии.
      const id = new URLSearchParams(window.location.search).get("licence");
      if (!id || !rows) return;
      window.history.replaceState(null, "", "/crm/admin");
      const row = rows.find((item) => item.id === id);
      if (row) setEditing(row);
    });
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
        <span className="flex min-w-0 max-w-52 flex-col" title={[row.name, row.director].filter(Boolean).join(" · ")}>
          <span className="truncate font-medium text-ink">{row.name}</span>
          <span className="truncate text-[12px] text-muted">{row.director ?? "нет директора"}</span>
        </span>
      ),
      exportValue: (row) => row.name,
    },
    {
      id: "status",
      header: "Доступ",
      sortValue: (row) => row.status,
      cell: (row) => (
        <span className="flex flex-col items-start gap-0.5">
          <Badge tone={blocked(row) || expired(row) ? "overdue" : row.licenceSet ? "sold" : undefined}>{accessText(row)}</Badge>
          {row.director && !row.directorReady ? (
            <span className="whitespace-nowrap text-[12px] text-bad-ink" title="Директор ещё не задал пароль по коду из письма">
              ждёт пароль директора
            </span>
          ) : null}
        </span>
      ),
      exportValue: (row) => [accessText(row), row.director && !row.directorReady ? "ждёт пароль директора" : ""].filter(Boolean).join(", "),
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
      sortValue: (row) => row.packages.length,
      cell: (row) =>
        row.packages.length === 0 ? (
          <span className="text-muted">только база</span>
        ) : row.packages.length === PACKAGES.length ? (
          <Badge tone="installment">Все пакеты</Badge>
        ) : (
          <span className="inline-flex gap-1">
            {PACKAGES.filter((item) => row.packages.includes(item.id)).map((item) => (
              <Badge key={item.id} tone="installment">
                {item.title}
              </Badge>
            ))}
          </span>
        ),
      exportValue: packagesText,
    },
    {
      id: "seats",
      header: "Места",
      numeric: true,
      sortValue: (row) => row.seatsUsed,
      cell: (row) => (
        <span className={row.seatLimit !== null && row.seatsUsed > row.seatLimit ? "text-bad-ink" : "text-ink"} title={`Активных учётных записей: ${seatsText(row)}`}>
          {row.seatsUsed}
          <span className="text-muted"> / {row.seatLimit === null ? "∞" : row.seatLimit}</span>
        </span>
      ),
      exportValue: seatsText,
    },
    { id: "projects", header: "ЖК", numeric: true, sortValue: (row) => row.projects, cell: (row) => row.projects, hideByDefault: true },
    { id: "units", header: "Квартир", numeric: true, sortValue: (row) => row.units, cell: (row) => row.units },
    {
      id: "lastSeen",
      header: "Последний вход",
      numeric: true,
      sortValue: (row) => (row.lastSeenAt ? -Date.parse(row.lastSeenAt) : 0),
      exportValue: (row) => (row.lastSeenAt ? adminTime(row.lastSeenAt) : ""),
      cell: (row) =>
        row.lastSeenAt ? (
          <span title={adminTime(row.lastSeenAt)}>{adminTimeShort(row.lastSeenAt)}</span>
        ) : (
          <span className="text-muted">не входили</span>
        ),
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
        // Строка сама открывает лицензию; в меню — то же и письмо директору, пока он не задал пароль.
        <ActionMenu
          className="h-11 px-2 text-[12px] md:h-7"
          items={[
            { label: "Лицензия и доступ", onSelect: () => setEditing(row) },
            ...(row.director && !row.directorReady
              ? [{ label: inviteBusy === row.id ? "Отправляю письмо…" : "Письмо директору ещё раз", disabled: inviteBusy !== null, onSelect: () => void resendInvite(row) }]
              : []),
          ]}
        />
      ),
    },
  ];

  async function resendInvite(row: TenantRow) {
    if (inviteBusy) return;
    setInviteBusy(row.id);
    try {
      const sent = await apiPost<{ email: string; devCode?: string }>(`/admin/tenants/${encodeURIComponent(row.id)}/invite`, {});
      setFailure("");
      announceDone(`Письмо с новым кодом ушло на ${sent.email}${sent.devCode ? ` · код (локальный стенд) ${sent.devCode}` : ""}`);
    } catch (reason) {
      setFailure(reasonOf(reason));
    }
    setInviteBusy(null);
  }

  return (
    <>
        <PageHeader
          title="Компании и лицензии"
          actions={
            <Button variant="primary" onClick={() => setCreating(true)}>
              Новая компания
            </Button>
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
            {failure ? <div className="mb-3"><Alert>{failure}</Alert></div> : null}
            <DataTable
              label="Компании"
              rows={rows}
              columns={columns}
              getRowId={(row) => row.id}
              onRowClick={(row) => setEditing(row)}
              empty="Компаний нет"
              search={false}
              exportName="samad-companies"
              compactTools
              toolbar={<TextField className="w-full md:w-80" aria-label="Поиск компании" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="название, ИНН, город или почта директора" />}
            />
          </>
        ) : null}
      {creating ? (
        <NewCompanyModal
          from={null}
          onClose={() => setCreating(false)}
          onCreated={async (created, email) => {
            setCreating(false);
            announceDone(createdText(created, email));
            const fresh = await fetchRows();
            // Сразу окно лицензии: пробная лицензия — только начало, купленное ставится сейчас.
            const row = fresh?.find((item) => item.id === created.tenantId);
            if (row) setEditing(row);
          }}
        />
      ) : null}
      {editing ? (
        <LicenceModal
          row={editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setLoad((current) => (current.state === "ready" ? { state: "ready", rows: current.rows.map((row) => (row.id === saved.id ? saved : row)) } : current));
            announceDone(`Лицензия «${saved.name}» сохранена`);
            setEditing(null);
          }}
        />
      ) : null}
    </>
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
