"use client";

import { useState } from "react";
import { MIN_PASSWORD, MODULES, NAV_GROUPS, employeeById, ROLE_LABEL, telHref, type Role } from "@wedom/shared";
import { Alert, Badge, Button, Checkbox, DataTable, Modal, PageHeader, Panel, SelectField, Tabs, TextField, focusFirstInvalid, type DataColumn } from "@wedom/ui";
import { ACTIONS, cellOf, usePermissions, type ActionId, type PermissionMatrix } from "@/lib/permissions";
import { apiDelete, apiInviteUser, apiPatch, apiPost, reasonOf } from "@/lib/api-client";
import { refreshDomains, refreshPermissions } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
import { useDemo, useDemoActions } from "@/lib/use-demo";

type UserRow = {
  id: string;
  name: string;
  position: string;
  email: string;
  phone: string;
  role: string;
  roleKey: Role;
  active: boolean;
};

const ROLES = Object.keys(ROLE_LABEL) as Role[];

const COLUMNS: DataColumn<UserRow>[] = [
  {
    id: "name",
    header: "ФИО",
    sortValue: (row) => row.name,
    cell: (row) => (
      <span className="whitespace-nowrap">
        <span className="font-medium">{row.name}</span>
        <span className="ml-2 text-secondary">{row.position}</span>
      </span>
    ),
  },
  {
    id: "email",
    header: "Почта",
    sortValue: (row) => row.email,
    cell: (row) => row.email,
  },
  {
    id: "phone",
    header: "Телефон",
    numeric: true,
    width: "168px",
    sortValue: (row) => row.phone,
    cell: (row) => (
      <a href={telHref(row.phone)} className="num whitespace-nowrap text-navy">
        {row.phone}
      </a>
    ),
  },
  {
    id: "role",
    header: "Роль",
    sortValue: (row) => row.role,
    cell: (row) => row.role,
  },
  {
    id: "status",
    header: "Статус",
    width: "120px",
    sortValue: (row) => (row.active ? 1 : 0),
    cell: (row) => <Badge tone={row.active ? "sold" : "neutral"}>{row.active ? "Активен" : "Отключён"}</Badge>,
  },
];

export default function UsersPage() {
  const state = useDemo();
  const perms = usePermissions();
  const live = useDataMode() === "live";
  const allowed = perms.canView(state.role, "users");
  const mayEdit = perms.can(state.role, "users", "edit");
  // Приглашение на сервере закрыто правом «users/create» — кнопка появляется ровно у тех, кому API её разрешит.
  const mayInvite = perms.can(state.role, "users", "create");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [tab, setTab] = useState("staff");
  const [inviteBusy, setInviteBusy] = useState("");
  const [inviteNote, setInviteNote] = useState("");
  const [inviteError, setInviteError] = useState("");
  const rows: UserRow[] = state.users.map((user) => {
    const employee = employeeById(state, user.employeeId);
    return {
      id: user.id,
      name: employee?.fullName ?? "—",
      position: employee?.position ?? "—",
      email: user.email,
      phone: user.phone,
      role: ROLE_LABEL[user.role],
      roleKey: user.role,
      active: user.active,
    };
  });

  // Приглашение живёт только в живой CRM: в демо-зоне /app этого блока нет.
  async function invite(row: UserRow) {
    if (inviteBusy) return;
    setInviteBusy(row.id);
    setInviteError("");
    setInviteNote("");
    try {
      const result = await apiInviteUser(row.id);
      setInviteNote(
        result.devCode
          ? `Код для ${row.email}: ${result.devCode}`
          : `Приглашение отправлено на ${row.email}.`,
      );
    } catch (reason) {
      setInviteError(reasonOf(reason));
    } finally {
      setInviteBusy("");
    }
  }

  const columns: DataColumn<UserRow>[] =
    live && mayInvite
      ? [
          ...COLUMNS,
          {
            id: "invite",
            header: "Приглашение",
            width: "140px",
            cell: (row) => (
              <Button
                variant="ghost"
                className="h-8 px-2 text-[12px] font-medium !text-navy md:h-8"
                disabled={Boolean(inviteBusy)}
                onClick={() => void invite(row)}
              >
                {inviteBusy === row.id ? "Отправляю…" : "Пригласить"}
              </Button>
            ),
          },
        ]
      : COLUMNS;

  return (
    <>
      <PageHeader
        title="Пользователи и роли"
        actions={
          perms.can(state.role, "users", "create") ? (
            <Button variant="primary" onClick={() => setCreating(true)}>
              + Пользователь
            </Button>
          ) : null
        }
      />
      {allowed ? (
        <>
          <Tabs
            variant="segmented"
            label="Раздел пользователей"
            tabs={[
              { id: "staff", label: "Сотрудники", count: rows.length },
              { id: "matrix", label: "Права ролей (меню)", count: ROLES.length },
            ]}
            value={tab}
            onChange={setTab}
          />
          {tab === "matrix" ? (
            <RoleMatrix editable={mayEdit} />
          ) : (
            <>
              {inviteNote ? (
                <p className="mb-3 border border-line bg-surface px-3 py-2 text-[13px] text-ink" role="status">
                  {inviteNote}
                </p>
              ) : null}
              {inviteError ? (
                <p className="mb-3 border border-line bg-surface px-3 py-2 text-[13px] text-bad-ink" role="alert">
                  {inviteError}
                </p>
              ) : null}
              <DataTable
                compactTools
                exportName="users"
                rows={rows}
                columns={columns}
                getRowId={(row) => row.id}
                empty="Нет пользователей"
                onRowClick={live && mayEdit && tab === "staff" ? (row) => setEditing(row) : undefined}
              />
            </>
          )}
          {creating || editing ? (
            <UserModal
              key={editing?.id ?? "new"}
              user={editing}
              isSelf={editing !== null && editing.id === state.sessionUserId}
              onClose={() => {
                setCreating(false);
                setEditing(null);
              }}
            />
          ) : null}
        </>
      ) : (
        <Panel className="px-4 py-6 text-[13px] text-secondary">Нет прав на этот раздел. Их выдаёт директор во вкладке «Права ролей».</Panel>
      )}
    </>
  );
}

const NO_LIQUIDATE = new Set(["today", "leads", "clients", "chess", "client-portal", "warehouse", "schedule", "projects", "employees", "counterparties", "accounts", "categories", "users", "exchangerates", "sms", "reports", "housing", "notifications", "modules", "rules", "assistant"]);
const NO_EXPORT = new Set(["notifications", "chess", "client-portal", "modules", "rules", "assistant", "today"]);
const NO_CREATE = new Set(["notifications", "reports", "modules", "assistant"]);

function applies(key: string, action: ActionId) {
  if (action === "liquidate") return !NO_LIQUIDATE.has(key);
  if (action === "export") return !NO_EXPORT.has(key);
  if (action === "create" || action === "edit") return !NO_CREATE.has(key);
  return true;
}

function RoleMatrix({ editable }: { editable: boolean }) {
  const perms = usePermissions();
  const [role, setRole] = useState<Role>("sales_manager");
  const [draft, setDraft] = useState<PermissionMatrix>({});
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState("");
  const sections = MODULES;
  const shown = dirty ? draft : perms.matrix;
  const countFor = (r: Role) => sections.filter((item) => cellOf(shown, r, item.key, "view")).length;

  function toggle(key: string, action: ActionId, value: boolean) {
    const next: PermissionMatrix = JSON.parse(JSON.stringify(dirty ? draft : perms.matrix));
    const row = (next[role] ??= {});
    const cell = (row[key] ??= {});
    cell[action] = value;
    if (action === "view" && !value) for (const other of ACTIONS) if (other.id !== "view") cell[other.id] = false;
    if (action !== "view" && value) cell.view = true;
    setDraft(next);
    setDirty(true);
    setMessage("");
  }

  async function save() {
    try {
      await perms.save(draft);
      setDirty(false);
      await refreshPermissions();
      setMessage("Права сохранены и уже действуют: меню, кнопки и запросы к API проверяют их.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Не удалось сохранить");
    }
  }

  return (
    <div className="grid gap-3 md:grid-cols-[220px_minmax(0,1fr)]">
      <Panel className="p-1.5">
        {ROLES.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setRole(item)}
            className={`flex h-11 w-full items-center justify-between px-2.5 text-left text-[13px] transition-colors duration-100 md:h-9 ${role === item ? "bg-tint font-medium text-navy-hover" : "text-ink hover:bg-canvas"}`}
            style={{ borderRadius: "var(--r-ctl)" }}
          >
            <span>{ROLE_LABEL[item]}</span>
            <span className="num text-[12px] text-secondary">{countFor(item)}</span>
          </button>
        ))}
      </Panel>
      <Panel className="overflow-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
          <p className="text-[12px] text-secondary">
            {editable ? "Отметьте, что разрешено роли. После сохранения права проверяют меню, кнопки и запросы к API." : "Права видны для просмотра. Менять их может только директор."}
          </p>
          {editable ? (
            <div className="flex gap-2">
              <Button disabled={!dirty} onClick={() => { setDirty(false); setMessage(""); }}>
                Отменить изменения
              </Button>
              <Button variant="primary" disabled={!dirty} onClick={save}>
                Сохранить права
              </Button>
            </div>
          ) : null}
        </div>
        {message ? <p className="border-b border-line bg-canvas px-3 py-1.5 text-[12px] text-ink">{message}</p> : null}
        <table className="w-full border-separate border-spacing-0 text-left text-[13px]">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="h-9 min-w-[180px] border-b border-line bg-subtle px-2 text-[12px] font-medium text-secondary">Раздел · {ROLE_LABEL[role]}</th>
              {ACTIONS.map((action) => (
                <th key={action.id} className="h-9 border-b border-line bg-subtle px-2 text-center text-[12px] font-medium text-secondary">
                  {action.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {NAV_GROUPS.map((group) => {
              const items = sections.filter((item) => item.group === group.id);
              if (!items.length) return null;
              return [
                // Group id and module key share this array, and "warehouse" is both — the prefix keeps them apart.
                <tr key={`group-${group.id}`}>
                  <td colSpan={ACTIONS.length + 1} className="h-8 border-b border-line bg-canvas px-2 text-[12px] font-medium text-muted">
                    {group.title}
                  </td>
                </tr>,
                ...items.map((item) => (
                  <tr key={item.key} className="even:bg-canvas/40">
                    <td className="h-9 border-b border-line px-2 text-ink">{item.title}</td>
                    {ACTIONS.map((action) => (
                      <td key={action.id} className="h-9 border-b border-line px-2 text-center">
                        {applies(item.key, action.id) ? (
                          <Checkbox
                            checked={cellOf(shown, role, item.key, action.id)}
                            disabled={!editable || (role === "director" && action.id === "view" && (item.key === "users" || item.key === "modules"))}
                            aria-label={`${item.title}: ${action.label}`}
                            onChange={(value) => toggle(item.key, action.id, value)}
                          />
                        ) : (
                          <span className="text-strong">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                )),
              ];
            })}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
function UserModal({ user, isSelf, onClose }: { user: UserRow | null; isSelf: boolean; onClose: () => void }) {
  const actions = useDemoActions();
  const [fullName, setFullName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [role, setRole] = useState<Role>(user?.roleKey ?? "sales_manager");
  const [active, setActive] = useState(user?.active ?? true);
  const [position, setPosition] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ fullName?: string; email?: string; password?: string }>({});
  const clearField = (key: "fullName" | "email" | "password") => setFieldErrors((prev) => ({ ...prev, [key]: undefined }));

  function close() {
    setError("");
    onClose();
  }

  async function submit() {
    if (saving || deleting || resetting) return;
    const found: { fullName?: string; email?: string; password?: string } = {};
    if (!user && !fullName.trim()) found.fullName = "Укажите ФИО сотрудника";
    if (!email.trim()) found.email = "Укажите почту для входа";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) found.email = "Почта выглядит как name@company.tj";
    if (!user && password.length < MIN_PASSWORD) found.password = `Пароль — не короче ${MIN_PASSWORD} символов`;
    if (found.fullName || found.email || found.password) {
      setFieldErrors(found);
      focusFirstInvalid();
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (user) {
        await apiPatch(`/users/${encodeURIComponent(user.id)}`, { email: email.trim(), phone: phone.trim(), role, active });
        await refreshDomains(["people"]);
      } else {
        const result = await actions.addUser({ fullName: fullName.trim(), email: email.trim(), phone: phone.trim(), role, position: position.trim(), password });
        if (!result.ok) {
          setError(result.reason);
          setSaving(false);
          return;
        }
      }
      onClose();
    } catch (reason) {
      setError(reasonOf(reason));
      setSaving(false);
    }
  }

  async function resetPassword() {
    if (!user || resetting) return;
    if (password.length < MIN_PASSWORD) {
      setError(`Пароль должен быть не короче ${MIN_PASSWORD} символов`);
      return;
    }
    setResetting(true);
    setError("");
    try {
      await apiPost(`/users/${encodeURIComponent(user.id)}/password`, { password });
      setPassword("");
      setNote("Пароль обновлён; все входы этого пользователя завершены.");
    } catch (reason) {
      setError(reasonOf(reason));
    }
    setResetting(false);
  }

  async function remove() {
    if (!user) return;
    setDeleting(true);
    setError("");
    try {
      await apiDelete(`/users/${encodeURIComponent(user.id)}`);
      await refreshDomains(["people"]);
      onClose();
    } catch (reason) {
      setError(reasonOf(reason));
      setConfirmDelete(false);
      setDeleting(false);
    }
  }

  return (
    <Modal
      open
      title={user ? `Учётная запись · ${user.name}` : "Новый пользователь"}
      onClose={close}
      footer={
        user && confirmDelete ? (
          <>
            <span className="mr-auto text-[12px] text-bad-ink">Вход будет удалён, карточка сотрудника останется в штате.</span>
            <Button onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="danger" onClick={remove} disabled={deleting}>
              {deleting ? "Удаляю…" : "Удалить безвозвратно"}
            </Button>
          </>
        ) : (
          <>
            {user && !isSelf ? (
              <span className="mr-auto">
                <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={saving || resetting}>
                  Удалить вход
                </Button>
              </span>
            ) : null}
            <Button onClick={close} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="primary" disabled={saving || deleting || resetting} onClick={submit}>
              {saving ? "Сохраняю…" : "Сохранить"}
            </Button>
          </>
        )
      }
    >
      <div className="grid gap-3">
        {user ? null : <TextField label="ФИО" value={fullName} error={fieldErrors.fullName} onChange={(event) => { setFullName(event.target.value); clearField("fullName"); }} autoFocus />}
        <TextField label="Почта" type="email" value={email} error={fieldErrors.email} onChange={(event) => { setEmail(event.target.value); clearField("email"); }} autoComplete="off" />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Телефон" className="num" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+992" />
          {user ? null : <TextField label="Должность" value={position} onChange={(event) => setPosition(event.target.value)} />}
        </div>
        {user ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <SelectField label="Роль" value={role} disabled={isSelf} onChange={(event) => setRole(event.target.value as Role)}>
                {ROLES.map((item) => (
                  <option key={item} value={item}>
                    {ROLE_LABEL[item]}
                  </option>
                ))}
              </SelectField>
              <div className="flex items-end pb-1">
                <Checkbox label="Доступ разрешён" checked={active} disabled={isSelf} onChange={setActive} />
              </div>
            </div>
            <div className="border-t border-line pt-3">
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <TextField
                  label="Новый пароль"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  hint={`Не короче ${MIN_PASSWORD} символов. Все активные сессии этого пользователя будут завершены.`}
                />
                <Button disabled={resetting || password.length < MIN_PASSWORD} onClick={resetPassword}>
                  {resetting ? "Меняю…" : "Сменить пароль"}
                </Button>
              </div>
            </div>
            {isSelf ? <p className="text-[12px] text-muted">Это ваш аккаунт: роль и доступ меняет другой директор.</p> : null}
            <p className="text-[12px] leading-5 text-secondary">
              Почта и телефон общий с карточкой сотрудника в «Сотрудниках». Роль применяется сразу, без перезахода.
            </p>
          </>
        ) : (
          <>
            <SelectField label="Роль" value={role} onChange={(event) => setRole(event.target.value as Role)}>
              {ROLES.map((item) => (
                <option key={item} value={item}>
                  {ROLE_LABEL[item]}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Пароль для входа"
              type="password"
              value={password}
              error={fieldErrors.password}
              onChange={(event) => {
                setPassword(event.target.value);
                clearField("password");
              }}
              autoComplete="new-password"
              hint={`Не короче ${MIN_PASSWORD} символов. Сотрудник сможет сменить его в меню профиля.`}
            />
          </>
        )}
        {note ? <p className="text-[12px] text-ink">{note}</p> : null}
        {error ? <Alert>{error}</Alert> : null}
      </div>
    </Modal>
  );
}
