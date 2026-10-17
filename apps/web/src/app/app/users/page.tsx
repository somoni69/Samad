"use client";

import { useState } from "react";
import { MIN_PASSWORD, MODULES, NAV_GROUPS, employeeById, ROLE_LABEL, telHref, type Role } from "@wedom/shared";
import { Badge, Button, DataTable, KpiGrid, Modal, PageHeader, Panel, SelectField, Tabs, TextField, type DataColumn } from "@wedom/ui";
import { ACTIONS, cellOf, usePermissions, type ActionId, type PermissionMatrix } from "@/lib/permissions";
import { refreshPermissions } from "@/lib/api-sync";
import { useDemo, useDemoActions } from "@/lib/use-demo";

type UserRow = {
  id: string;
  name: string;
  position: string;
  email: string;
  phone: string;
  role: string;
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
  const allowed = perms.canView(state.role, "users");
  const mayEdit = perms.can(state.role, "users", "edit");
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("staff");
  const rows: UserRow[] = state.users.map((user) => {
    const employee = employeeById(state, user.employeeId);
    return {
      id: user.id,
      name: employee?.fullName ?? "—",
      position: employee?.position ?? "—",
      email: user.email,
      phone: user.phone,
      role: ROLE_LABEL[user.role],
      active: user.active,
    };
  });

  return (
    <>
      <PageHeader
        title="Пользователи и роли"
        description="Сотрудники, у которых есть вход в систему, и их роли."
        actions={
          perms.can(state.role, "users", "create") ? (
            <Button variant="primary" onClick={() => setOpen(true)}>
              +Пользователь
            </Button>
          ) : null
        }
      />
      {allowed ? (
        <>
          <KpiGrid items={[{ label: "Пользователи", value: String(rows.length) }, { label: "Активные", value: String(rows.filter((row) => row.active).length) }]} />
          <Tabs
            tabs={[
              { id: "staff", label: "Сотрудники", count: rows.length },
              { id: "matrix", label: "Права ролей (меню)", count: ROLES.length },
            ]}
            value={tab}
            onChange={setTab}
          />
          {tab === "matrix" ? <RoleMatrix editable={mayEdit} /> : <DataTable exportName="users" rows={rows} columns={COLUMNS} getRowId={(row) => row.id} empty="Нет пользователей" />}
          {open ? <UserModal onClose={() => setOpen(false)} /> : null}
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
            style={{ borderRadius: 6 }}
          >
            <span>{ROLE_LABEL[item]}</span>
            <span className="num text-[12px] text-secondary">{countFor(item)}</span>
          </button>
        ))}
      </Panel>
      <Panel className="overflow-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
          <p className="text-[12px] text-secondary">
            {editable ? "Отметьте, что разрешено роли. Сохраняется в базе, изменение попадает в журнал." : "Права видны для просмотра. Менять их может только директор."}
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
                <tr key={group.id}>
                  <td colSpan={ACTIONS.length + 1} className="h-8 border-b border-line bg-canvas px-2 text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                    {group.title}
                  </td>
                </tr>,
                ...items.map((item) => (
                  <tr key={item.key} className="even:bg-[#fafbfd]">
                    <td className="h-9 border-b border-line px-2 text-ink">{item.title}</td>
                    {ACTIONS.map((action) => (
                      <td key={action.id} className="h-9 border-b border-line px-2 text-center">
                        {applies(item.key, action.id) ? (
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[#2B5ED3]"
                            checked={cellOf(shown, role, item.key, action.id)}
                            disabled={!editable || (role === "director" && action.id === "view" && (item.key === "users" || item.key === "modules"))}
                            aria-label={`${item.title}: ${action.label}`}
                            onChange={(event) => toggle(item.key, action.id, event.target.checked)}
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
function UserModal({ onClose }: { onClose: () => void }) {
  const actions = useDemoActions();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<Role>("sales_manager");
  const [position, setPosition] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (saving) return;
    setSaving(true);
    const result = await actions.addUser({ fullName, email, phone, role, position, password });
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    onClose();
  }

  return (
    <Modal
      open
      title="+Пользователь"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" disabled={saving} onClick={submit}>
            {saving ? "Сохраняю…" : "Сохранить"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <TextField label="ФИО" value={fullName} onChange={(event) => setFullName(event.target.value)} autoFocus />
        <TextField label="Почта" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="off" />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Телефон" className="num" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+992" />
          <TextField label="Должность" value={position} onChange={(event) => setPosition(event.target.value)} />
        </div>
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
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="new-password"
          hint={`Не короче ${MIN_PASSWORD} символов. Сотрудник сможет сменить его в меню профиля.`}
        />
        {error ? (
          <p className="text-[12px] text-[#7F1D1D]" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
