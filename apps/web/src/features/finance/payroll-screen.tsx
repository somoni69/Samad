"use client";

import { useState } from "react";
import { formatMoney, payrollNet, sum2, type PayrollRow } from "@wedom/shared";
import { Badge, Button, DataTable, FilterBar, Modal, PageHeader, PeriodFilter, Tabs, TextField, type DataColumn } from "@wedom/ui";
import { apiPost, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { useCan } from "@/lib/permissions";
import { run } from "@/lib/action-feedback";
import { downloadCsv } from "./csv";
import { Money } from "./display";
import { periodLabel } from "./labels";
import { employeeLabel } from "./lookup";

export function PayrollScreen() {
  const state = useDemo();
  const actions = useDemoActions();
  const live = useDataMode() === "live";
  const [tab, setTab] = useState("all");
  const [range, setRange] = useState({ from: "", to: "" });
  const [accrueOpen, setAccrueOpen] = useState(false);
  const [period, setPeriod] = useState(state.today.slice(0, 7));
  const [accruing, setAccruing] = useState(false);
  const [accrueError, setAccrueError] = useState("");
  const [notice, setNotice] = useState("");
  const can = useCan("payroll");

  async function accrue() {
    if (accruing) return;
    if (!/^\d{4}-\d{2}$/.test(period)) {
      setAccrueError("Укажите период");
      return;
    }
    setAccruing(true);
    setAccrueError("");
    try {
      const result = await apiPost<{ created: number; skipped: number }>("/payroll/accrue", { period });
      await refreshDomains(["payroll"]);
      setAccrueOpen(false);
      setNotice(`Начислено строк: ${result.created}. Пропущено уже начисленных: ${result.skipped}.`);
    } catch (error) {
      setAccrueError(reasonOf(error));
    } finally {
      setAccruing(false);
    }
  }
  const scoped = state.payroll.filter((row) => (!range.from || row.period.slice(0, 7) >= range.from.slice(0, 7)) && (!range.to || row.period.slice(0, 7) <= range.to.slice(0, 7)));
  const rows = scoped.filter((row) => tab === "all" || (tab === "paid") === row.paid).sort((a, b) => employeeLabel(state, a.employeeId).localeCompare(employeeLabel(state, b.employeeId), "ru"));

  const columns: DataColumn<PayrollRow>[] = [
    {
      id: "employee",
      header: "Сотрудник",
      sortValue: (row) => employeeLabel(state, row.employeeId),
      cell: (row) => employeeLabel(state, row.employeeId) || "—",
    },
    {
      id: "period",
      header: "Период",
      width: "110px",
      sortValue: (row) => row.period,
      cell: (row) => periodLabel(row.period),
    },
    {
      id: "base",
      header: "Оклад",
      numeric: true,
      sortValue: (row) => row.baseSalary,
      footer: (items) => formatMoney(sum2(items.map((row) => row.baseSalary)), "TJS"),
      cell: (row) => <Money value={row.baseSalary} currency="TJS" />,
    },
    {
      id: "bonus",
      header: "Премия",
      numeric: true,
      sortValue: (row) => row.bonus,
      footer: (items) => formatMoney(sum2(items.map((row) => row.bonus)), "TJS"),
      cell: (row) => <Money value={row.bonus} currency="TJS" />,
    },
    {
      id: "advance",
      header: "Аванс",
      numeric: true,
      sortValue: (row) => row.advance,
      footer: (items) => formatMoney(sum2(items.map((row) => row.advance)), "TJS"),
      cell: (row) => <Money value={row.advance} currency="TJS" />,
    },
    {
      id: "deduction",
      header: "Удержание",
      numeric: true,
      sortValue: (row) => row.deduction,
      footer: (items) => formatMoney(sum2(items.map((row) => row.deduction)), "TJS"),
      cell: (row) => <Money value={row.deduction} currency="TJS" />,
    },
    {
      id: "net",
      header: "К выплате",
      numeric: true,
      sortValue: (row) => payrollNet(row),
      footer: (items) => formatMoney(sum2(items.map((row) => payrollNet(row))), "TJS"),
      cell: (row) => <Money value={payrollNet(row)} currency="TJS" />,
    },
    {
      id: "status",
      header: "Статус",
      width: "220px",
      sortValue: (row) => (row.paid ? 1 : 0),
      cell: (row) =>
        row.paid ? (
          <Badge tone="sold">Выплачено</Badge>
        ) : (
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <Badge tone="neutral">Не выплачено</Badge>
            {can.edit ? (
              <Button variant="primary" className="h-7 px-2" onClick={() => void run(actions.payPayroll(row.id))}>
                Выплатить
              </Button>
            ) : null}
          </span>
        ),
    },
  ];

  function exportCsv() {
    downloadCsv("ведомость.csv", [
      ["Сотрудник", "Период", "Оклад", "Премия", "Аванс", "Удержание", "К выплате", "Статус"],
      ...rows.map((row) => [
        employeeLabel(state, row.employeeId),
        periodLabel(row.period),
        formatMoney(row.baseSalary, "TJS"),
        formatMoney(row.bonus, "TJS"),
        formatMoney(row.advance, "TJS"),
        formatMoney(row.deduction, "TJS"),
        formatMoney(payrollNet(row), "TJS"),
        row.paid ? "Выплачено" : "Не выплачено",
      ]),
    ]);
  }

  return (
    <>
      <PageHeader
        title="Ведомость"
        description="Начисления в сомони. Выплата доступна, пока строка не оплачена: она отмечает ведомость и проводит расход по расчётному счёту."
        actions={
          <>
            {can.export ? <Button onClick={exportCsv}>CSV</Button> : null}
            {live && can.create ? (
              <Button variant="primary" onClick={() => setAccrueOpen(true)}>
                Начислить
              </Button>
            ) : null}
          </>
        }
      />
      {notice ? (
        <p className="mb-3 border border-line bg-surface px-3 py-2 text-[13px] text-secondary" style={{ borderRadius: 2 }} role="status">
          {notice}
        </p>
      ) : null}
      <Tabs
        tabs={[
          { id: "all", label: "Все", count: scoped.length },
          { id: "unpaid", label: "Не выплачены", count: scoped.filter((row) => !row.paid).length },
          { id: "paid", label: "Выплачены", count: scoped.filter((row) => row.paid).length },
        ]}
        value={tab}
        onChange={setTab}
      />
      <FilterBar>
        <PeriodFilter today={state.today} from={range.from} to={range.to} onChange={setRange} />
      </FilterBar>
      <DataTable rows={rows} columns={columns} getRowId={(row) => row.id} empty="Нет строк ведомости" />

      <Modal
        open={accrueOpen}
        title="Начислить зарплату"
        onClose={() => {
          if (accruing) return;
          setAccrueOpen(false);
          setAccrueError("");
        }}
        footer={
          <>
            <Button disabled={accruing} onClick={() => setAccrueOpen(false)}>
              Отмена
            </Button>
            <Button variant="primary" disabled={accruing} onClick={() => void accrue()}>
              {accruing ? "Начисляю…" : "Начислить"}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <TextField label="Период" type="month" value={period} onChange={(event) => setPeriod(event.target.value)} />
          <p className="text-[12px] leading-5 text-secondary">
            Строки создаются по активным сотрудникам с окладом. Премии, авансы и удержания бухгалтер заполняет отдельно.
            Уже начисленные строки этого периода не дублируются.
          </p>
          {accrueError ? <p className="text-[12px] text-bad-ink">{accrueError}</p> : null}
        </div>
      </Modal>
    </>
  );
}
