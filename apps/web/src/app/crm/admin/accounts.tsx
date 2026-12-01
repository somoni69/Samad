"use client";

import { useCallback, useEffect, useState } from "react";
import { ActionMenu, Alert, Badge, Button, DataTable, focusFirstInvalid, Modal, PageHeader, SelectField, TextField, type DataColumn } from "@wedom/ui";
import { announceDone } from "@/lib/action-feedback";
import { apiGet, apiPatch, apiPost, reasonOf } from "@/lib/api-client";
import { adminTime, useAdmin, useAdminGuard } from "./admin-shell";

/** "admin": the whole panel. "manager": connection requests only. */
export type AdminRole = "admin" | "manager";

export const ROLE_TEXT: Record<AdminRole, string> = { admin: "Администратор", manager: "Менеджер" };

export interface AdminMe {
  email: string;
  name: string;
  owner: boolean;
  role: AdminRole;
}

interface AdminAccountRow {
  id: string;
  email: string;
  name: string;
  owner: boolean;
  role: AdminRole;
  active: boolean;
  twoFactor: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

const small = "h-11 px-2 text-[12px] md:h-7";

/** A generated password is shown once, right here: the server keeps only its hash. */
function Handover({ email, password }: { email: string; password: string }) {
  return (
    <div className="rounded-ctl border border-line bg-canvas px-3 py-2 text-[13px] leading-5 text-ink" role="status">
      Пароль для <span className="font-medium">{email}</span>: <span className="num select-all break-all font-medium">{password}</span>
      <span className="mt-1 block text-[12px] leading-4 text-secondary">
        Передайте его лично: больше он нигде не показывается. При первом входе администратор привяжет приложение-аутентификатор и сменит пароль в «Мой вход».
      </span>
    </div>
  );
}

/** Samad's administrators: the owner adds, disables and resets them. The page is the owner's only. */
export function AdminsScreen() {
  const { me } = useAdmin();
  const guard = useAdminGuard();
  const [rows, setRows] = useState<AdminAccountRow[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [handover, setHandover] = useState<{ email: string; password: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await apiGet<AdminAccountRow[]>("/admin/admins"));
    } catch (reason) {
      if (!guard(reason)) setError(reasonOf(reason));
    }
  }, [guard]);

  useEffect(() => {
    if (me.owner) void load();
  }, [load, me.owner]);

  async function change(row: AdminAccountRow, body: { active?: boolean; role?: AdminRole; resetPassword?: boolean; resetTwoFactor?: boolean }, done: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const saved = await apiPatch<{ admin: AdminAccountRow; password?: string }>(`/admin/admins/${encodeURIComponent(row.id)}`, body);
      setRows((current) => (current ?? []).map((item) => (item.id === row.id ? saved.admin : item)));
      if (saved.password) setHandover({ email: saved.admin.email, password: saved.password });
      else announceDone(done);
    } catch (reason) {
      if (!guard(reason)) setError(reasonOf(reason));
    }
    setBusy(false);
  }

  if (!me.owner) {
    return (
      <>
        <PageHeader title="Администраторы" />
        <Alert>Администраторами управляет только владелец панели.</Alert>
      </>
    );
  }

  const columns: DataColumn<AdminAccountRow>[] = [
    {
      id: "email",
      header: "Администратор",
      pin: true,
      card: "title",
      sortValue: (row) => row.email,
      exportValue: (row) => row.email,
      cell: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-ink">{row.email}</span>
          {row.name ? <span className="truncate text-[12px] text-muted">{row.name}</span> : null}
        </span>
      ),
    },
    {
      id: "role",
      header: "Роль",
      sortValue: (row) => (row.owner ? 0 : row.role === "admin" ? 1 : 2),
      exportValue: (row) => (row.owner ? "Владелец" : ROLE_TEXT[row.role]),
      cell: (row) => (row.owner ? "Владелец" : ROLE_TEXT[row.role]),
    },
    {
      id: "state",
      header: "Доступ",
      card: "value",
      sortValue: (row) => (row.owner ? 0 : row.active ? 1 : 2),
      exportValue: (row) => (row.owner ? "Владелец" : row.active ? "Открыт" : "Отключён"),
      cell: (row) => (row.owner ? <Badge tone="installment">Владелец</Badge> : row.active ? <Badge tone="sold">Открыт</Badge> : <Badge tone="overdue">Отключён</Badge>),
    },
    {
      id: "twoFactor",
      header: "Код входа",
      sortValue: (row) => Number(row.twoFactor),
      exportValue: (row) => (row.twoFactor ? "привязан" : "не привязан"),
      cell: (row) => (row.twoFactor ? <span className="text-secondary">привязан</span> : <span className="text-bad-ink">не привязан</span>),
    },
    {
      id: "last",
      header: "Последний вход",
      numeric: true,
      card: "detail",
      sortValue: (row) => (row.lastLoginAt ? -Date.parse(row.lastLoginAt) : 0),
      exportValue: (row) => (row.lastLoginAt ? adminTime(row.lastLoginAt) : ""),
      cell: (row) => (row.lastLoginAt ? adminTime(row.lastLoginAt) : <span className="text-muted">ещё не входил</span>),
    },
    { id: "created", header: "Добавлен", numeric: true, hideByDefault: true, sortValue: (row) => row.createdAt, cell: (row) => adminTime(row.createdAt) },
    {
      id: "actions",
      header: "",
      card: "actions",
      cell: (row) =>
        row.owner ? null : (
          <ActionMenu
            className={small}
            items={[
              row.role === "manager"
                ? { label: "Сделать администратором", disabled: busy, onSelect: () => void change(row, { role: "admin" }, `${row.email} теперь администратор`) }
                : { label: "Сделать менеджером", disabled: busy, onSelect: () => void change(row, { role: "manager" }, `${row.email} теперь менеджер: только заявки`) },
              { label: "Новый пароль", disabled: busy, onSelect: () => void change(row, { resetPassword: true }, "") },
              { label: "Сбросить код входа", disabled: busy || !row.twoFactor, onSelect: () => void change(row, { resetTwoFactor: true }, `Код входа ${row.email} сброшен`) },
              row.active
                ? { label: "Отключить", tone: "danger" as const, disabled: busy, onSelect: () => void change(row, { active: false }, `${row.email} отключён`) }
                : { label: "Включить", disabled: busy, onSelect: () => void change(row, { active: true }, `${row.email} снова может входить`) },
            ]}
          />
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Администраторы"
        description="Каждый входит своим паролем и кодом из приложения. Администратор видит всю панель, менеджер — только заявки на подключение. Добавляет и отключает учётные записи только владелец."
        actions={
          <Button variant="primary" onClick={() => setAdding(true)}>
            Добавить учётную запись
          </Button>
        }
      />
      {error ? (
        <div className="mb-3">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      {rows === null && !error ? (
        <p className="text-[13px] text-secondary" role="status">
          Загружаю…
        </p>
      ) : null}
      {rows ? <DataTable label="Администраторы" rows={rows} columns={columns} getRowId={(row) => row.id} empty="Администраторов нет" search={false} /> : null}
      {adding ? (
        <AddAdminModal
          onClose={() => setAdding(false)}
          onAdded={(made) => {
            setAdding(false);
            setRows((current) => [...(current ?? []), made.admin]);
            setHandover({ email: made.admin.email, password: made.password });
          }}
        />
      ) : null}
      {handover ? (
        <Modal open title="Пароль выдан" onClose={() => setHandover(null)} footer={<Button variant="primary" onClick={() => setHandover(null)}>Передал, закрыть</Button>}>
          <Handover email={handover.email} password={handover.password} />
        </Modal>
      ) : null}
    </>
  );
}

function AddAdminModal({ onClose, onAdded }: { onClose: () => void; onAdded: (made: { admin: AdminAccountRow; password: string }) => void }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<AdminRole>("manager");
  const [emailError, setEmailError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function add() {
    if (busy) return;
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setEmailError("Укажите почту");
      focusFirstInvalid();
      return;
    }
    setBusy(true);
    setError("");
    try {
      onAdded(await apiPost<{ admin: AdminAccountRow; password: string }>("/admin/admins", { email: email.trim(), name: name.trim(), role }));
    } catch (reason) {
      setError(reasonOf(reason));
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="Новая учётная запись"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" disabled={busy} onClick={() => void add()}>
            {busy ? "Добавляю…" : "Добавить"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Почта"
            type="email"
            value={email}
            error={emailError}
            onChange={(event) => {
              setEmail(event.target.value);
              setEmailError("");
            }}
          />
          <TextField label="Имя" value={name} onChange={(event) => setName(event.target.value)} />
        </div>
        <SelectField label="Роль" value={role} onChange={(event) => setRole(event.target.value as AdminRole)}>
          <option value="manager">Менеджер — только заявки на подключение</option>
          <option value="admin">Администратор — вся панель</option>
        </SelectField>
        <p className="text-[12px] leading-4 text-secondary">Пароль сгенерируется и покажется один раз. При первом входе человек привяжет приложение для кодов.</p>
        {error ? <Alert>{error}</Alert> : null}
      </div>
    </Modal>
  );
}

/** The signed-in administrator's own entrance: a new password, or a new phone for the codes. */
export function MyAccessModal({ me, onClose, onSignedOut }: { me: AdminMe; onClose: () => void; onSignedOut: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [errors, setErrors] = useState<{ current?: string; next?: string }>({});
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  async function savePassword() {
    if (busy) return;
    const found: typeof errors = {};
    if (!current) found.current = "Укажите текущий пароль";
    if (next.length < 12) found.next = "Не короче 12 символов";
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirstInvalid();
      return;
    }
    setBusy(true);
    setError("");
    setNote("");
    try {
      await apiPost("/admin/auth/password", { current, next });
      setCurrent("");
      setNext("");
      setNote("Пароль изменён. Входы на других устройствах завершены.");
    } catch (reason) {
      setError(reasonOf(reason));
    }
    setBusy(false);
  }

  async function resetTwoFactor() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await apiPost("/admin/auth/two-factor/reset", {});
      onSignedOut();
    } catch (reason) {
      setError(reasonOf(reason));
      setBusy(false);
    }
  }

  return (
    <Modal open title="Мой вход" onClose={onClose} footer={<Button onClick={onClose}>Закрыть</Button>}>
      <div className="grid gap-4">
        <p className="text-[13px] leading-5 text-ink">
          {me.email}
          {me.owner ? <span className="text-secondary"> · владелец</span> : null}
        </p>
        <section className="grid gap-2">
          <h3 className="wedom-group-title">Пароль</h3>
          {me.owner ? (
            <p className="text-[12px] leading-4 text-secondary">
              Пароль владельца хранится на сервере. Новый: <span className="num">node apps/api/scripts/admin-password.mjs</span>, строку хеша заменить в
              .env и перезапустить API.
            </p>
          ) : (
            <>
              <TextField
                label="Текущий пароль"
                type="password"
                autoComplete="current-password"
                value={current}
                error={errors.current}
                onChange={(event) => {
                  setCurrent(event.target.value);
                  setErrors((prev) => ({ ...prev, current: undefined }));
                }}
              />
              <TextField
                label="Новый пароль"
                type="password"
                autoComplete="new-password"
                value={next}
                error={errors.next}
                hint="Не короче 12 символов"
                onChange={(event) => {
                  setNext(event.target.value);
                  setErrors((prev) => ({ ...prev, next: undefined }));
                }}
              />
              <Button variant="primary" className="w-fit" disabled={busy} onClick={() => void savePassword()}>
                Сменить пароль
              </Button>
            </>
          )}
        </section>
        <section className="grid gap-2">
          <h3 className="wedom-group-title">Код входа</h3>
          <p className="text-[12px] leading-4 text-secondary">
            Новый телефон: сбросьте привязку, пока старый ещё под рукой. Вы выйдете из панели, а при следующем входе привяжете приложение заново.
          </p>
          {confirmReset ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" disabled={busy} onClick={() => void resetTwoFactor()}>
                Сбросить и выйти
              </Button>
              <Button disabled={busy} onClick={() => setConfirmReset(false)}>
                Не сбрасывать
              </Button>
            </div>
          ) : (
            <Button className="w-fit" disabled={busy} onClick={() => setConfirmReset(true)}>
              Перепривязать приложение
            </Button>
          )}
        </section>
        {note ? (
          <p className="text-[13px] text-secondary" role="status">
            {note}
          </p>
        ) : null}
        {error ? <Alert>{error}</Alert> : null}
      </div>
    </Modal>
  );
}
