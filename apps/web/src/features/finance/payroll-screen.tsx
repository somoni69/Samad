"use client";

import { useState } from "react";
import { formatMoney, payrollNet, sum2, type PayrollRow } from "@wedom/shared";
import { Badge, Button, DataTable, Filters, Modal, NumberField, PageHeader, PeriodFilter, SelectField, Tabs, TextField, type DataColumn } from "@wedom/ui";
import { apiDelete, apiPatch, apiPost, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
import { useFindTerm, useJumpApply } from "@/lib/find-param";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { useCan } from "@/lib/permissions";
import { run } from "@/lib/action-feedback";
import { escapeHtml, openPrint } from "@/features/print/open-print";
import { downloadCsv } from "./csv";
import { Money } from "./display";
import { periodLabel } from "./labels";
import { employeeLabel } from "./lookup";

/** Row actions share one compact width so the status cell reads as a block instead of three ragged buttons. */
const ROW_ACTION = "min-w-[88px] justify-center px-2";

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
  const [adjustRow, setAdjustRow] = useState<PayrollRow | null>(null);
  const [bonus, setBonus] = useState("0");
  const [advance, setAdvance] = useState("0");
  const [deduction, setDeduction] = useState("0");
  const [adjusting, setAdjusting] = useState(false);
  const [adjustError, setAdjustError] = useState("");
  const [payRow, setPayRow] = useState<PayrollRow | null>(null);
  const [payAccountId, setPayAccountId] = useState("");
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");
  const [deleteRow, setDeleteRow] = useState<PayrollRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  // Период и вкладка, выбранные человеком, не должны прятать найденное: переход раскрывает список целиком,
  // а таблица оставляет в нём строки найденного человека.
  const findTerm = useFindTerm();
  useJumpApply((jump) => {
    if (!jump.find) return;
    setTab("all");
    setRange({ from: "", to: "" });
  });
  const can = useCan("payroll");
  const bankAccounts = state.accounts.filter((account) => account.type === "bank" && account.currency === "TJS");

  function openAdjust(row: PayrollRow) {
    setAdjustRow(row);
    setBonus(String(row.bonus));
    setAdvance(String(row.advance));
    setDeduction(String(row.deduction));
    setAdjustError("");
  }

  async function saveAdjust() {
    if (!adjustRow || adjusting) return;
    const values = [bonus, advance, deduction].map((value) => Number(value.trim().replace(/\s/g, "").replace(",", ".")));
    if (values.some((value) => !Number.isFinite(value) || value < 0)) {
      setAdjustError("Премия, аванс и удержание должны быть неотрицательными числами");
      return;
    }
    setAdjusting(true);
    setAdjustError("");
    try {
      const updated = await apiPatch<PayrollRow>(`/payroll/${encodeURIComponent(adjustRow.id)}`, {
        bonus: values[0],
        advance: values[1],
        deduction: values[2],
      });
      await refreshDomains(["payroll"]);
      setAdjustRow(null);
      setNotice(`Строка обновлена. К выплате: ${formatMoney(payrollNet(updated), "TJS")}`);
    } catch (error) {
      setAdjustError(reasonOf(error));
    } finally {
      setAdjusting(false);
    }
  }

  function openPay(row: PayrollRow) {
    setPayRow(row);
    setPayAccountId(bankAccounts[0]?.id ?? "");
    setPayError("");
  }

  async function pay() {
    if (!payRow || paying) return;
    if (!payAccountId) {
      setPayError("Выберите банковский счёт для выплаты");
      return;
    }
    setPaying(true);
    setPayError("");
    try {
      await apiPost(`/payroll/${encodeURIComponent(payRow.id)}/pay`, { accountId: payAccountId });
      await refreshDomains(["payroll", "cash"]);
      const net = payrollNet(payRow);
      setPayRow(null);
      setNotice(`Выплачено: ${formatMoney(net, "TJS")}`);
    } catch (error) {
      setPayError(reasonOf(error));
    } finally {
      setPaying(false);
    }
  }

  async function removeRow() {
    if (!deleteRow || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await apiDelete(`/payroll/${encodeURIComponent(deleteRow.id)}`);
      await refreshDomains(["payroll"]);
      setDeleteRow(null);
      setNotice(`Строка ${periodLabel(deleteRow.period)} удалена`);
    } catch (error) {
      setDeleteError(reasonOf(error));
    } finally {
      setDeleting(false);
    }
  }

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
  const previewNumber = (value: string) => {
    const parsed = Number(value.trim().replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const adjustNet = adjustRow
    ? payrollNet({
        ...adjustRow,
        bonus: previewNumber(bonus),
        advance: previewNumber(advance),
        deduction: previewNumber(deduction),
      })
    : 0;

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
      width: "292px",
      sortValue: (row) => (row.paid ? 1 : 0),
      cell: (row) =>
        row.paid ? (
          <Badge tone="sold">Выплачено</Badge>
        ) : (
          <span className="flex flex-col items-start gap-1.5 whitespace-nowrap">
            <Badge tone="neutral">Не выплачено</Badge>
            {can.edit ? (
              // One line, one size: equal-width actions keep the eye on the money instead of on the ragged buttons.
              <span className="flex items-center gap-1.5">
                {live ? (
                  <Button className={ROW_ACTION} onClick={() => openAdjust(row)}>
                    Изменить
                  </Button>
                ) : null}
                <Button
                  variant="primary"
                  className={ROW_ACTION}
                  onClick={() => (live ? openPay(row) : void run(actions.payPayroll(row.id)))}
                >
                  Выплатить
                </Button>
                {live ? (
                  <Button
                    variant="danger"
                    className={ROW_ACTION}
                    onClick={() => {
                      setDeleteRow(row);
                      setDeleteError("");
                    }}
                  >
                    Удалить
                  </Button>
                ) : null}
              </span>
            ) : null}
          </span>
        ),
    },
    ...(can.export
      ? [
          {
            id: "print",
            header: "Листок",
            width: "96px",
            cell: (row: PayrollRow) => (
              <Button className={ROW_ACTION} onClick={() => printSlip(row)}>
                Печать
              </Button>
            ),
          } satisfies DataColumn<PayrollRow>,
        ]
      : []),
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

  function slipHtml(row: PayrollRow) {
    const rows: [string, string][] = [
      ["Сотрудник", employeeLabel(state, row.employeeId) || "—"],
      ["Период", periodLabel(row.period)],
      ["Оклад", formatMoney(row.baseSalary, "TJS")],
      ["Премия", formatMoney(row.bonus, "TJS")],
      ["Аванс", formatMoney(row.advance, "TJS")],
      ["Удержание", formatMoney(row.deduction, "TJS")],
      ["К выплате", formatMoney(payrollNet(row), "TJS")],
      ["Статус", row.paid ? "Выплачено" : "Не выплачено"],
    ];
    const body = rows.map(([label, value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join("");
    return `<h1>Расчётный листок</h1><table><tbody>${body}</tbody></table>
<p style="margin-top:18px">Сотрудник ____________________&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Бухгалтер ____________________</p>`;
  }

  function printSlip(row: PayrollRow) {
    const name = employeeLabel(state, row.employeeId) || "Сотрудник";
    openPrint(`Расчётный листок ${name}`, slipHtml(row), { kind: "payroll", id: row.id });
  }

  function printRegister() {
    const body = rows
      .map(
        (row) =>
          `<tr><td>${escapeHtml(employeeLabel(state, row.employeeId) || "—")}</td><td>${escapeHtml(periodLabel(row.period))}</td><td class="num right">${escapeHtml(formatMoney(row.baseSalary, "TJS"))}</td><td class="num right">${escapeHtml(formatMoney(row.bonus, "TJS"))}</td><td class="num right">${escapeHtml(formatMoney(row.advance, "TJS"))}</td><td class="num right">${escapeHtml(formatMoney(row.deduction, "TJS"))}</td><td class="num right">${escapeHtml(formatMoney(payrollNet(row), "TJS"))}</td><td>${row.paid ? "Выплачено" : "Не выплачено"}</td></tr>`,
      )
      .join("");
    const total = sum2(rows.map((row) => payrollNet(row)));
    openPrint(
      "Ведомость на выплату",
      `<h1>Ведомость на выплату</h1>
<table><thead><tr><th>Сотрудник</th><th>Период</th><th class="right">Оклад</th><th class="right">Премия</th><th class="right">Аванс</th><th class="right">Удержание</th><th class="right">К выплате</th><th>Статус</th></tr></thead>
<tbody>${body || '<tr><td colspan="8">Начислений нет</td></tr>'}</tbody>
<tfoot><tr><td colspan="6"><b>Итого</b></td><td class="num right"><b>${escapeHtml(formatMoney(total, "TJS"))}</b></td><td></td></tr></tfoot></table>
<p style="margin-top:18px">Бухгалтер ____________________&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Кассир ____________________</p>`,
    );
  }

  return (
    <>
      <PageHeader
        title="Ведомость"
        actions={
          live && can.create ? (
            <Button variant="primary" onClick={() => setAccrueOpen(true)}>
              Начислить
            </Button>
          ) : null
        }
      />
      {notice ? (
        <p className="mb-3 border border-line bg-surface px-3 py-2 text-[13px] text-secondary" style={{ borderRadius: "var(--r-ctl)" }} role="status">
          {notice}
        </p>
      ) : null}
      <Tabs
        variant="segmented"
        label="Статус выплаты"
        tabs={[
          { id: "all", label: "Все", count: scoped.length },
          { id: "unpaid", label: "Не выплачены", count: scoped.filter((row) => !row.paid).length },
          { id: "paid", label: "Выплачены", count: scoped.filter((row) => row.paid).length },
        ]}
        value={tab}
        onChange={setTab}
      />
      <Filters activeCount={range.from || range.to ? 1 : 0} onReset={() => setRange({ from: "", to: "" })}>
        <PeriodFilter today={state.today} from={range.from} to={range.to} onChange={setRange} />
      </Filters>
      <DataTable
        moreItems={can.export ? [{ label: "Печать ведомости", onSelect: printRegister }, { label: "Скачать CSV", onSelect: exportCsv }] : undefined}
        rows={rows}
        columns={columns}
        getRowId={(row) => row.id}
        initialQuery={findTerm}
        empty="Нет строк ведомости"
      />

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
            Строки создаются по активным сотрудникам с окладом. Премии, авансы и удержания заполняются кнопкой
            «Изменить» в строке. Уже начисленные строки этого периода не дублируются.
          </p>
          {accrueError ? <p className="text-[12px] text-bad-ink" role="alert">{accrueError}</p> : null}
        </div>
      </Modal>

      <Modal
        open={Boolean(adjustRow)}
        title={adjustRow ? `Изменить · ${employeeLabel(state, adjustRow.employeeId)}` : "Изменить строку"}
        onClose={() => {
          if (adjusting) return;
          setAdjustRow(null);
          setAdjustError("");
        }}
        footer={
          <>
            <Button disabled={adjusting} onClick={() => setAdjustRow(null)}>
              Отмена
            </Button>
            <Button variant="primary" disabled={adjusting} onClick={() => void saveAdjust()}>
              {adjusting ? "Сохраняю…" : "Сохранить"}
            </Button>
          </>
        }
      >
        {adjustRow ? (
          <div className="grid gap-3">
            <p className="text-[12px] text-secondary">
              Период {periodLabel(adjustRow.period)} · оклад <span className="num">{formatMoney(adjustRow.baseSalary, "TJS")}</span>
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <NumberField label="Премия, с." value={bonus} onChange={(event) => setBonus(event.target.value)} />
              <NumberField label="Аванс, с." value={advance} onChange={(event) => setAdvance(event.target.value)} />
              <NumberField label="Удержание, с." value={deduction} onChange={(event) => setDeduction(event.target.value)} />
            </div>
            <p className="text-[13px] text-secondary">
              К выплате: <span className="num font-medium text-ink">{formatMoney(adjustNet, "TJS")}</span>
            </p>
            {adjustError ? <p className="text-[12px] text-bad-ink" role="alert">{adjustError}</p> : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(payRow)}
        title="Выплатить зарплату"
        onClose={() => {
          if (paying) return;
          setPayRow(null);
          setPayError("");
        }}
        footer={
          <>
            <Button disabled={paying} onClick={() => setPayRow(null)}>
              Отмена
            </Button>
            <Button variant="primary" disabled={paying || bankAccounts.length === 0} onClick={() => void pay()}>
              {paying ? "Выплачиваю…" : "Выплатить"}
            </Button>
          </>
        }
      >
        {payRow ? (
          <div className="grid gap-3">
            <p className="text-[13px] text-ink">
              {employeeLabel(state, payRow.employeeId)} · {periodLabel(payRow.period)}
            </p>
            <p className="text-[13px] text-secondary">
              К выплате: <span className="num font-medium text-ink">{formatMoney(payrollNet(payRow), "TJS")}</span>
            </p>
            <SelectField label="Счёт выплаты" value={payAccountId} onChange={(event) => setPayAccountId(event.target.value)}>
              {bankAccounts.length === 0 ? <option value="">Нет банковского счёта TJS</option> : null}
              {bankAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {formatMoney(account.balance, "TJS")}
                </option>
              ))}
            </SelectField>
            <p className="text-[12px] leading-5 text-secondary">
              Сумма спишется с выбранного расчётного счёта и попадёт в кассу как расход «Зарплата». Выплаченную строку
              изменить уже нельзя.
            </p>
            {payError ? <p className="text-[12px] text-bad-ink" role="alert">{payError}</p> : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleteRow)}
        title="Удалить строку ведомости"
        onClose={() => {
          if (deleting) return;
          setDeleteRow(null);
          setDeleteError("");
        }}
        footer={
          <>
            <Button disabled={deleting} onClick={() => setDeleteRow(null)}>
              Отмена
            </Button>
            <Button variant="danger" disabled={deleting} onClick={() => void removeRow()}>
              {deleting ? "Удаляю…" : "Удалить безвозвратно"}
            </Button>
          </>
        }
      >
        {deleteRow ? (
          <div className="grid gap-3">
            <p className="text-[13px] text-ink">
              {employeeLabel(state, deleteRow.employeeId)} · {periodLabel(deleteRow.period)}
            </p>
            <p className="text-[12px] leading-5 text-secondary">
              Строка ещё не выплачена, поэтому её можно удалить. Начисление за период можно будет создать заново.
            </p>
            {deleteError ? <p className="text-[12px] text-bad-ink" role="alert">{deleteError}</p> : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
