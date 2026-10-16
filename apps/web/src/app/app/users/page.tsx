"use client";

import { useState } from "react";
import { canSee, employeeById, ROLE_LABEL, telHref, type Role } from "@wedom/shared";
import { Badge, Button, DataTable, KpiGrid, Modal, PageHeader, Panel, SelectField, TextField, type DataColumn } from "@wedom/ui";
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
          <DataTable exportName="users" rows={rows} columns={COLUMNS} getRowId={(row) => row.id} empty="Нет пользователей" />
          {open ? <UserModal onClose={() => setOpen(false)} /> : null}
        </>
      ) : (
        <Panel className="px-4 py-6 text-[13px] text-secondary">Раздел доступен только директору.</Panel>
      )}
    </>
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
