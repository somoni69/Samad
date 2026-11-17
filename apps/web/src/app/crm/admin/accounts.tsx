"use client";

import { useCallback, useEffect, useState } from "react";
import { formatDateTime } from "@wedom/shared";
import { Alert, Badge, Button, focusFirstInvalid, Modal, TextField } from "@wedom/ui";
import { apiGet, apiPatch, apiPost, reasonOf } from "@/lib/api-client";

export interface AdminMe {
  email: string;
  name: string;
  owner: boolean;
}

interface AdminAccountRow {
  id: string;
  email: string;
  name: string;
  owner: boolean;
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

/** Samad's administrators: the owner adds, disables and resets them. Opened by the owner only. */
export function AdminsModal({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<AdminAccountRow[] | null>(null);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [emailError, setEmailError] = useState("");
  const [busy, setBusy] = useState(false);
  const [handover, setHandover] = useState<{ email: string; password: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await apiGet<AdminAccountRow[]>("/admin/admins"));
    } catch (reason) {
      setError(reasonOf(reason));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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
      const made = await apiPost<{ admin: AdminAccountRow; password: string }>("/admin/admins", { email: email.trim(), name: name.trim() });
      setRows((current) => [...(current ?? []), made.admin]);
      setHandover({ email: made.admin.email, password: made.password });
      setEmail("");
      setName("");
    } catch (reason) {
      setError(reasonOf(reason));
    }
    setBusy(false);
  }

  async function change(row: AdminAccountRow, body: { active?: boolean; resetPassword?: boolean; resetTwoFactor?: boolean }) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const saved = await apiPatch<{ admin: AdminAccountRow; password?: string }>(`/admin/admins/${encodeURIComponent(row.id)}`, body);
      setRows((current) => (current ?? []).map((item) => (item.id === row.id ? saved.admin : item)));
      setHandover(saved.password ? { email: saved.admin.email, password: saved.password } : null);
    } catch (reason) {
      setError(reasonOf(reason));
    }
    setBusy(false);
  }

  return (
    <Modal open title="Администраторы Samad" onClose={onClose} footer={<Button onClick={onClose}>Закрыть</Button>}>
      <div className="grid gap-4">
        <p className="text-[12px] leading-4 text-secondary">
          Каждый входит своим паролем и кодом из приложения-аутентификатора. Администратор меняет лицензии компаний; добавлять и отключать
          администраторов может только владелец.
        </p>
        {rows === null && !error ? <p className="text-[13px] text-secondary" role="status">Загружаю…</p> : null}
        <ul className="grid gap-2">
          {(rows ?? []).map((row) => (
            <li key={row.id} className="rounded-ctl border border-line px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 truncate text-[13px] font-medium text-ink">{row.email}</span>
                {row.owner ? <Badge tone="installment">Владелец</Badge> : null}
                {row.active ? null : <Badge tone="overdue">Отключён</Badge>}
                {row.twoFactor ? <Badge tone="sold">Код привязан</Badge> : <Badge>Код не привязан</Badge>}
              </div>
              <p className="mt-1 text-[12px] leading-4 text-muted">
                {row.name ? `${row.name} · ` : ""}
                {row.lastLoginAt ? `последний вход ${formatDateTime(row.lastLoginAt)}` : "ещё не входил"}
              </p>
              {row.owner ? null : (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button className={small} disabled={busy} onClick={() => void change(row, { active: !row.active })}>
                    {row.active ? "Отключить" : "Включить"}
                  </Button>
                  <Button className={small} disabled={busy} onClick={() => void change(row, { resetPassword: true })}>
                    Новый пароль
                  </Button>
                  <Button className={small} disabled={busy || !row.twoFactor} onClick={() => void change(row, { resetTwoFactor: true })}>
                    Сбросить код входа
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {handover ? <Handover email={handover.email} password={handover.password} /> : null}
        <section className="grid gap-2">
          <h3 className="wedom-group-title">Добавить администратора</h3>
          <div className="grid gap-2 sm:grid-cols-2">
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
          <Button variant="primary" className="w-fit" disabled={busy} onClick={() => void add()}>
            Добавить
          </Button>
        </section>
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
