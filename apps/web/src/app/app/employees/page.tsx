"use client";

import { useState } from "react";
import { formatMoney, sum2, telHref, type Employee } from "@wedom/shared";
import { Badge, Button, DataTable, KpiGrid, Modal, NumberField, PageHeader, Tabs, TextField, type DataColumn } from "@wedom/ui";
import { parseDecimal } from "@/features/directories/parse";
import { useDemo, useDemoActions } from "@/lib/use-demo";

type EmployeeRow = Employee & { n: number };

function formatPercent(value: number) {
  return `${new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)} %`;
}

const COLUMNS: DataColumn<EmployeeRow>[] = [
  {
    id: "n",
    header: "№",
    numeric: true,
    width: "64px",
    sortValue: (row) => row.n,
    footer: () => "Итого",
    cell: (row) => row.n,
  },
  {
    id: "name",
    header: "ФИО",
    sortValue: (row) => row.fullName,
    cell: (row) => <span className="whitespace-nowrap">{row.fullName}</span>,
  },
  {
    id: "position",
    header: "Должность",
    sortValue: (row) => row.position,
    cell: (row) => row.position,
  },
  {
    id: "department",
    header: "Отдел",
    sortValue: (row) => row.department,
    cell: (row) => row.department,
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
    id: "salary",
    header: "Оклад",
    numeric: true,
    sortValue: (row) => row.salaryTjs,
    footer: (rows) => formatMoney(sum2(rows.map((row) => row.salaryTjs)), "TJS"),
    cell: (row) => formatMoney(row.salaryTjs, "TJS"),
  },
  {
    id: "percent",
    header: "% продаж",
    numeric: true,
    width: "110px",
    sortValue: (row) => row.salesPercent,
    cell: (row) => formatPercent(row.salesPercent),
  },
  {
    id: "status",
    header: "Статус",
    width: "120px",
    sortValue: (row) => row.status,
    cell: (row) => <Badge tone={row.status === "active" ? "sold" : "overdue"}>{row.status === "active" ? "Работает" : "Уволен"}</Badge>,
  },
];

export default function EmployeesPage() {
  const state = useDemo();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("active");
  const rows = state.employees.map((employee, index) => ({ ...employee, n: index + 1 }));
  const active = rows.filter((row) => row.status === "active").length;
  const shown = tab === "all" ? rows : rows.filter((row) => (tab === "active" ? row.status === "active" : row.status !== "active"));

  return (
    <>
      <PageHeader
        title="Сотрудники"
        description="Штат, должности и оклады."
        actions={
          <Button variant="primary" onClick={() => setOpen(true)}>
            + Сотрудник
          </Button>
        }
      />
      <KpiGrid
        items={[
          { label: "Всего", value: String(rows.length) },
          { label: "Работают", value: String(active) },
          { label: "Фонд окладов", value: formatMoney(sum2(rows.map((row) => row.salaryTjs)), "TJS") },
        ]}
      />
      <Tabs
        tabs={[
          { id: "active", label: "Работают", count: active },
          { id: "fired", label: "Уволены", count: rows.length - active },
          { id: "all", label: "Все", count: rows.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      <DataTable exportName="employees" rows={shown} columns={COLUMNS} getRowId={(row) => row.id} empty="Нет сотрудников" />
      {open ? <EmployeeModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function EmployeeModal({ onClose }: { onClose: () => void }) {
  const actions = useDemoActions();
  const [fullName, setFullName] = useState("");
  const [position, setPosition] = useState("");
  const [department, setDepartment] = useState("");
  const [phone, setPhone] = useState("");
  const [salary, setSalary] = useState("");
  const [error, setError] = useState("");

  function submit() {
    const salaryTjs = parseDecimal(salary);
    if (!fullName.trim() || !position.trim() || !department.trim() || !phone.trim() || salaryTjs == null) {
      setError("Укажите ФИО, должность, отдел, телефон и оклад.");
      return;
    }
    actions.addEmployee({
      fullName: fullName.trim(),
      position: position.trim(),
      department: department.trim(),
      phone: phone.trim(),
      salaryTjs,
    });
    onClose();
  }

  return (
    <Modal
      open
      title="Новый сотрудник"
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
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Должность" value={position} onChange={(event) => setPosition(event.target.value)} />
          <TextField label="Отдел" value={department} onChange={(event) => setDepartment(event.target.value)} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Телефон" className="num" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+992" />
          <NumberField label="Оклад, TJS" value={salary} onChange={(event) => setSalary(event.target.value)} />
        </div>
        {error ? <p className="text-[12px] text-[#7F1D1D]">{error}</p> : null}
      </div>
    </Modal>
  );
}
