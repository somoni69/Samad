"use client";

import { useEffect, useState } from "react";
import { formatMoney, sum2, telHref, textMatches, type Employee } from "@wedom/shared";
import { Badge, Button, DataTable, Modal, NumberField, PageHeader, SelectField, Tabs, TextField, focusFirstInvalid, type DataColumn } from "@wedom/ui";
import { parseDecimal } from "@/features/directories/parse";
import { apiDelete, apiPatch, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
import { useFindTerm } from "@/lib/find-param";
import { useCan } from "@/lib/permissions";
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
  const can = useCan("employees");
  const live = useDataMode() === "live";
  const findTerm = useFindTerm();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [tab, setTab] = useState("active");
  // A found employee may be on the staff list rather than the active one, so the jump opens «Все».
  useEffect(() => {
    if (findTerm) setTab("all");
  }, [findTerm]);
  const rows = state.employees.map((employee, index) => ({ ...employee, n: index + 1 }));
  const active = rows.filter((row) => row.status === "active").length;
  const shown = tab === "all" ? rows : rows.filter((row) => (tab === "active" ? row.status === "active" : row.status !== "active"));

  return (
    <>
      <PageHeader
        title="Сотрудники"
        actions={
          can.create ? (
            <Button variant="primary" onClick={() => setCreating(true)}>
              + Сотрудник
            </Button>
          ) : null
        }
      />
      <Tabs
        variant="segmented"
        label="Статус сотрудника"
        tabs={[
          { id: "active", label: "Работают", count: active },
          { id: "fired", label: "Уволены", count: rows.length - active },
          { id: "all", label: "Все", count: rows.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      <DataTable
        compactTools
        initialQuery={findTerm}
        rowMatches={textMatches}
        exportName={can.export ? "employees" : undefined}
        rows={shown}
        columns={COLUMNS}
        getRowId={(row) => row.id}
        empty="Нет сотрудников"
        onRowClick={live && can.edit ? (row) => setEditing(row) : undefined}
      />
      {creating || editing ? (
        <EmployeeModal
          key={editing?.id ?? "new"}
          employee={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
        />
      ) : null}
    </>
  );
}

function EmployeeModal({ employee, onClose }: { employee: Employee | null; onClose: () => void }) {
  const actions = useDemoActions();
  const [fullName, setFullName] = useState(employee?.fullName ?? "");
  const [position, setPosition] = useState(employee?.position ?? "");
  const [department, setDepartment] = useState(employee?.department ?? "");
  const [phone, setPhone] = useState(employee?.phone ?? "");
  const [salary, setSalary] = useState(employee ? String(employee.salaryTjs) : "");
  const [status, setStatus] = useState<Employee["status"]>(employee?.status ?? "active");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<"fullName" | "position" | "department" | "phone" | "salary", string>>>({});
  const clearField = (key: keyof typeof fieldErrors) => setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  function close() {
    setError("");
    setFieldErrors({});
    onClose();
  }

  async function submit() {
    if (saving || deleting) return;
    const salaryTjs = parseDecimal(salary);
    const found: typeof fieldErrors = {};
    if (!fullName.trim()) found.fullName = "Укажите ФИО";
    if (!position.trim()) found.position = "Укажите должность";
    if (!department.trim()) found.department = "Укажите отдел";
    if (!phone.trim()) found.phone = "Укажите телефон";
    if (salaryTjs == null) found.salary = salary.trim() === "" ? "Укажите оклад" : "Оклад — число";
    setFieldErrors(found);
    if (Object.keys(found).length > 0 || salaryTjs == null) {
      setError("");
      focusFirstInvalid();
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (employee) {
        await apiPatch(`/employees/${encodeURIComponent(employee.id)}`, {
          fullName: fullName.trim(),
          position: position.trim(),
          department: department.trim(),
          phone: phone.trim(),
          salaryTjs,
          status,
        });
        await refreshDomains(["people"]);
      } else {
        const result = await actions.addEmployee({
          fullName: fullName.trim(),
          position: position.trim(),
          department: department.trim(),
          phone: phone.trim(),
          salaryTjs,
        });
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

  async function remove() {
    if (!employee) return;
    setDeleting(true);
    setError("");
    try {
      await apiDelete(`/employees/${encodeURIComponent(employee.id)}`);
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
      title={employee ? "Сотрудник" : "Новый сотрудник"}
      onClose={close}
      footer={
        employee && confirmDelete ? (
          <>
            <span className="mr-auto text-[12px] text-bad-ink">Карточка сотрудника будет удалена без возможности восстановления.</span>
            <Button onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="danger" onClick={remove} disabled={deleting}>
              {deleting ? "Удаляю…" : "Удалить безвозвратно"}
            </Button>
          </>
        ) : (
          <>
            {employee ? (
              <span className="mr-auto">
                <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={saving}>
                  Удалить карточку
                </Button>
              </span>
            ) : null}
            <Button onClick={close} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="primary" disabled={saving || deleting} onClick={submit}>
              {saving ? "Сохраняю…" : "Сохранить"}
            </Button>
          </>
        )
      }
    >
      <div className="grid gap-3">
        <TextField label="ФИО" value={fullName} error={fieldErrors.fullName} onChange={(event) => { setFullName(event.target.value); clearField("fullName"); }} autoFocus />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Должность" value={position} error={fieldErrors.position} onChange={(event) => { setPosition(event.target.value); clearField("position"); }} />
          <TextField label="Отдел" value={department} error={fieldErrors.department} onChange={(event) => { setDepartment(event.target.value); clearField("department"); }} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Телефон" className="num" value={phone} error={fieldErrors.phone} onChange={(event) => { setPhone(event.target.value); clearField("phone"); }} placeholder="+992" />
          <NumberField label="Оклад, TJS" value={salary} error={fieldErrors.salary} onChange={(event) => { setSalary(event.target.value); clearField("salary"); }} />
        </div>
        {employee ? (
          <>
            <SelectField label="Статус" value={status} onChange={(event) => setStatus(event.target.value as Employee["status"])}>
              <option value="active">Работает</option>
              <option value="dismissed">Уволен</option>
            </SelectField>
            <p className="text-[12px] leading-5 text-secondary">
              Уволенный сотрудник исчезает из выбора исполнителей, но сохраняет историю документов. Удаление доступно только карточке без
              договоров, зарплаты, задач и учётной записи.
            </p>
          </>
        ) : null}
        {error ? <p className="text-[12px] text-bad-ink" role="alert">{error}</p> : null}
      </div>
    </Modal>
  );
}
