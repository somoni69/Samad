"use client";

import { useState } from "react";
import { MODULES, NAV_GROUPS, canSee, employeeById, ROLE_LABEL, telHref, type Role } from "@wedom/shared";
import { Badge, Button, DataTable, KpiGrid, Modal, PageHeader, Panel, SelectField, Tabs, TextField, type DataColumn } from "@wedom/ui";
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
  const allowed = canSee(state.role, "users");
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
          allowed ? (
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
          {tab === "matrix" ? <RoleMatrix /> : <DataTable exportName="users" rows={rows} columns={COLUMNS} getRowId={(row) => row.id} empty="Нет пользователей" />}
          {open ? <UserModal onClose={() => setOpen(false)} /> : null}
        </>
      ) : (
        <Panel className="px-4 py-6 text-[13px] text-secondary">Раздел доступен только директору.</Panel>
      )}
    </>
  );
}

function RoleMatrix() {
  const sections = MODULES.filter((item) => item.group !== "general" || item.key !== "notifications");
  return (
    <Panel className="overflow-auto">
      <p className="border-b border-line px-3 py-2 text-[12px] text-secondary">
        Какие разделы меню видит роль. Права доступны для просмотра: в демо они заданы сборкой и не редактируются.
      </p>
      <table className="w-full border-separate border-spacing-0 text-left text-[13px]">
        <thead className="sticky top-0 z-10">
          <tr>
            <th className="h-9 min-w-[200px] border-b border-line bg-subtle px-2 text-[12px] font-medium text-secondary">Раздел</th>
            {ROLES.map((role) => (
              <th key={role} className="h-9 border-b border-line bg-subtle px-2 text-center text-[12px] font-medium text-secondary">
                <div className="min-w-[88px] leading-4">{ROLE_LABEL[role]}</div>
                <div className="num text-[11px] font-normal text-muted">{sections.filter((item) => canSee(role, item.key)).length}</div>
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
                <td colSpan={ROLES.length + 1} className="h-8 border-b border-line bg-canvas px-2 text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                  {group.title}
                </td>
              </tr>,
              ...items.map((item) => (
                <tr key={item.key} className="even:bg-[#fafbfd]">
                  <td className="h-9 border-b border-line px-2 text-ink">{item.title}</td>
                  {ROLES.map((role) => (
                    <td key={role} className="h-9 border-b border-line px-2 text-center">
                      {canSee(role, item.key) ? <span className="font-medium text-navy" aria-label="доступ есть">✓</span> : <span className="text-strong" aria-label="доступа нет">—</span>}
                    </td>
                  ))}
                </tr>
              )),
            ];
          })}
        </tbody>
      </table>
    </Panel>
  );
}
function UserModal({ onClose }: { onClose: () => void }) {
  const actions = useDemoActions();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<Role>("sales_manager");
  const [position, setPosition] = useState("");
  const [error, setError] = useState("");

  function submit() {
    const result = actions.addUser({
      fullName,
      email,
      phone,
      role,
      position,
    });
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
          <Button variant="primary" onClick={submit}>
            Сохранить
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
        {error ? (
          <p className="text-[12px] text-[#7F1D1D]" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
