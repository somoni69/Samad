"use client";

import { useEffect, useState } from "react";
import {
  employeeById,
  formatMoney,
  payrollAdjustProblem,
  payrollChanged,
  payrollNet,
  payrollPayable,
  payrollPeriodProblem,
  sum2,
  type PayrollRow,
} from "@wedom/shared";
import {
  ActionMenu,
  Alert,
  Badge,
  Button,
  DataTable,
  Filters,
  Modal,
  NumberField,
  PageHeader,
  PeriodFilter,
  SelectField,
  Tabs,
  TextField,
  focusFirstInvalid,
  type DataColumn,
  type MenuItem,
} from "@wedom/ui";
import { apiDelete, apiGet, apiPatch, apiPost, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
import { useFindTerm, useJumpApply } from "@/lib/find-param";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { useCan } from "@/lib/permissions";
import { announceDone, run } from "@/lib/action-feedback";
import { escapeHtml, openPrint } from "@/features/print/open-print";
import { parseAmount } from "./convert";
import { downloadCsv } from "./csv";
import { Money } from "./display";
import { periodLabel } from "./labels";

type AdjustKey = "bonus" | "advance" | "deduction";
const ADJUST_KEYS: AdjustKey[] = ["bonus", "advance", "deduction"];

/** What «Начислить» would do for the chosen month, as the API counts it (GET /payroll/accrual). */
interface AccrualPreview {
  period: string;
  fresh: { employeeId: string; fullName: string; salaryTjs: number }[];
  total: number;
  existing: number;
  withoutSalary: string[];
}

function rowsWord(count: number) {
  const tens = count % 100;
  const ones = count % 10;
  if (ones === 1 && tens !== 11) return "строка";
  if (ones >= 2 && ones <= 4 && (tens < 12 || tens > 14)) return "строки";
  return "строк";
}

function someNames(names: string[]) {
  if (names.length <= 3) return names.join(", ");
  return `${names.slice(0, 3).join(", ")} и ещё ${names.length - 3}`;
}

/** Empty is zero; otherwise a sum in somoni with at most two decimals, as the API takes it. */
function amountProblem(raw: string): string | null {
  const text = raw.replace(/\s/g, "");
  if (!text) return null;
  if (text.startsWith("-")) return "Сумма не может быть меньше нуля";
  if (!/^\d+(?:[.,]\d+)?$/.test(text)) return "Введите сумму числом, например 1500 или 1500,50";
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) return "Не больше двух знаков после запятой";
  return null;
}

function amountOf(raw: string) {
  const text = raw.replace(/\s/g, "");
  if (!text) return 0;
  const value = parseAmount(text);
  return Number.isFinite(value) ? value : 0;
}

export function PayrollScreen() {
  const state = useDemo();
  const actions = useDemoActions();
  const live = useDataMode() === "live";
  const [tab, setTab] = useState("all");
  const [range, setRange] = useState({ from: "", to: "" });

  const [accrueOpen, setAccrueOpen] = useState(false);
  const [period, setPeriod] = useState(state.today.slice(0, 7));
  const [periodError, setPeriodError] = useState("");
  const [preview, setPreview] = useState<AccrualPreview | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [accruing, setAccruing] = useState(false);
  const [accrueError, setAccrueError] = useState("");

  const [adjustRow, setAdjustRow] = useState<PayrollRow | null>(null);
  const [adjustValues, setAdjustValues] = useState<Record<AdjustKey, string>>({ bonus: "0", advance: "0", deduction: "0" });
  const [adjustErrors, setAdjustErrors] = useState<Partial<Record<AdjustKey, string>>>({});
  const [adjustOver, setAdjustOver] = useState<{ key: AdjustKey; text: string } | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const [adjustError, setAdjustError] = useState("");

  const [payRow, setPayRow] = useState<PayrollRow | null>(null);
  const [payAccountId, setPayAccountId] = useState("");
  const [payFieldError, setPayFieldError] = useState("");
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");

  const [batchOpen, setBatchOpen] = useState(false);
  const [batchPeriod, setBatchPeriod] = useState("");
  const [batchAccountId, setBatchAccountId] = useState("");
  const [batchErrors, setBatchErrors] = useState<{ period?: string; accountId?: string }>({});
  const [batchPaying, setBatchPaying] = useState(false);
  const [batchError, setBatchError] = useState("");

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
  const noBankText = "Нет банковского счёта в TJS: заведите его в разделе «Счета»";

  // У бухгалтера есть ведомость, но нет списка сотрудников: имя приходит со строкой из API.
  const nameOf = (row: PayrollRow) => employeeById(state, row.employeeId)?.fullName || row.employeeName || "";

  // Предпросмотр начисления считает сервер: список сотрудников бухгалтеру не виден.
  useEffect(() => {
    if (!accrueOpen || !live || payrollPeriodProblem(period, state.today)) {
      setPreview(null);
      setPreviewError("");
      return;
    }
    let alive = true;
    setPreview(null);
    setPreviewError("");
    apiGet<AccrualPreview>(`/payroll/accrual?period=${encodeURIComponent(period)}`)
      .then((value) => {
        if (alive) setPreview(value);
      })
      .catch((error: unknown) => {
        if (alive) setPreviewError(reasonOf(error));
      });
    return () => {
      alive = false;
    };
  }, [accrueOpen, live, period, state.today]);

  function openAccrue() {
    setPeriod(state.today.slice(0, 7));
    setPeriodError("");
    setAccrueError("");
    setAccrueOpen(true);
  }

  async function accrue() {
    if (accruing) return;
    const problem = payrollPeriodProblem(period, state.today);
    if (problem) {
      setPeriodError(problem);
      focusFirstInvalid();
      return;
    }
    setAccruing(true);
    setAccrueError("");
    try {
      const result = await apiPost<{ created: number; skipped: number }>("/payroll/accrue", { period });
      await refreshDomains(["payroll"]);
      setAccrueOpen(false);
      announceDone(
        result.created > 0
          ? `Начислено за ${periodLabel(period)}: ${result.created} ${rowsWord(result.created)}`
          : `Все сотрудники с окладом уже в ведомости за ${periodLabel(period)}`,
      );
    } catch (error) {
      setAccrueError(reasonOf(error));
    } finally {
      setAccruing(false);
    }
  }

  function openAdjust(row: PayrollRow) {
    setAdjustRow(row);
    setAdjustValues({ bonus: String(row.bonus), advance: String(row.advance), deduction: String(row.deduction) });
    setAdjustErrors({});
    setAdjustOver(null);
    setAdjustError("");
  }

  function patchAdjust(key: AdjustKey, value: string) {
    setAdjustValues((prev) => ({ ...prev, [key]: value }));
    setAdjustErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    // «Больше начисленного» зависит от всех трёх полей: правка любого из них снимает эту ошибку.
    setAdjustOver(null);
  }

  const adjustFigures = adjustRow
    ? {
        baseSalary: adjustRow.baseSalary,
        bonus: amountOf(adjustValues.bonus),
        advance: amountOf(adjustValues.advance),
        deduction: amountOf(adjustValues.deduction),
      }
    : null;

  async function saveAdjust() {
    if (!adjustRow || !adjustFigures || adjusting) return;
    const found: Partial<Record<AdjustKey, string>> = {};
    for (const key of ADJUST_KEYS) {
      const problem = amountProblem(adjustValues[key]);
      if (problem) found[key] = problem;
    }
    if (Object.keys(found).length > 0) {
      setAdjustErrors(found);
      focusFirstInvalid();
      return;
    }
    const over = payrollAdjustProblem(adjustFigures);
    if (over) {
      setAdjustOver({ key: adjustFigures.advance > 0 || adjustFigures.deduction === 0 ? "advance" : "deduction", text: over });
      focusFirstInvalid();
      return;
    }
    if (!payrollChanged(adjustRow, adjustFigures)) {
      setAdjustRow(null);
      return;
    }
    setAdjusting(true);
    setAdjustError("");
    try {
      const updated = await apiPatch<PayrollRow>(`/payroll/${encodeURIComponent(adjustRow.id)}`, {
        bonus: adjustFigures.bonus,
        advance: adjustFigures.advance,
        deduction: adjustFigures.deduction,
      });
      await refreshDomains(["payroll"]);
      setAdjustRow(null);
      announceDone(`Строка сохранена · к выплате ${formatMoney(payrollNet(updated), "TJS")}`);
    } catch (error) {
      setAdjustError(reasonOf(error));
    } finally {
      setAdjusting(false);
    }
  }

  function openPay(row: PayrollRow) {
    setPayRow(row);
    setPayAccountId(bankAccounts[0]?.id ?? "");
    setPayFieldError("");
    setPayError("");
  }

  const payNet = payRow ? payrollNet(payRow) : 0;
  const payAccount = bankAccounts.find((account) => account.id === payAccountId);
  const payShort = payAccount && payAccount.balance < payNet - 0.001 ? `На счёте ${formatMoney(payAccount.balance, "TJS")}, а к выплате ${formatMoney(payNet, "TJS")}` : "";

  async function pay() {
    if (!payRow || paying) return;
    const problem = !payAccountId ? (bankAccounts.length ? "Выберите счёт" : noBankText) : payShort;
    if (problem) {
      setPayFieldError(problem);
      focusFirstInvalid();
      return;
    }
    setPaying(true);
    setPayError("");
    try {
      await apiPost(`/payroll/${encodeURIComponent(payRow.id)}/pay`, { accountId: payAccountId });
      await refreshDomains(["payroll", "cash"]);
      setPayRow(null);
      announceDone(`Выплачено ${nameOf(payRow) || "сотруднику"}: ${formatMoney(payNet, "TJS")}`);
    } catch (error) {
      setPayError(reasonOf(error));
    } finally {
      setPaying(false);
    }
  }

  // Месяцы, в которых есть что выплачивать, — новые сверху.
  const openPeriods = [...new Set(state.payroll.filter((row) => !row.paid).map((row) => row.period))].sort().reverse();
  const batch = payrollPayable(state.payroll, batchPeriod);
  const batchRows = [...batch.payable].sort((a, b) => nameOf(a).localeCompare(nameOf(b), "ru"));
  const batchAccount = bankAccounts.find((account) => account.id === batchAccountId);
  const batchShort =
    batchAccount && batch.total > 0 && batchAccount.balance < batch.total - 0.001
      ? `На счёте ${formatMoney(batchAccount.balance, "TJS")}, а к выплате ${formatMoney(batch.total, "TJS")}`
      : "";

  function openBatch() {
    const first = openPeriods.find((value) => payrollPayable(state.payroll, value).payable.length > 0) ?? openPeriods[0] ?? "";
    setBatchPeriod(first);
    setBatchAccountId(bankAccounts[0]?.id ?? "");
    setBatchErrors({});
    setBatchError("");
    setBatchOpen(true);
  }

  async function payBatch() {
    if (batchPaying) return;
    const found: { period?: string; accountId?: string } = {};
    if (!batchPeriod) found.period = "Невыплаченных строк нет";
    else if (batch.payable.length === 0) found.period = `За ${periodLabel(batchPeriod)} нечего выплачивать: у строк итог нулевой`;
    if (!batchAccountId) found.accountId = bankAccounts.length ? "Выберите счёт" : noBankText;
    else if (batchShort) found.accountId = batchShort;
    if (found.period || found.accountId) {
      setBatchErrors(found);
      focusFirstInvalid();
      return;
    }
    setBatchPaying(true);
    setBatchError("");
    try {
      const result = await apiPost<{ paid: number; total: number }>("/payroll/pay-period", { period: batchPeriod, accountId: batchAccountId });
      await refreshDomains(["payroll", "cash"]);
      setBatchOpen(false);
      announceDone(`Ведомость за ${periodLabel(batchPeriod)} выплачена: ${result.paid} ${rowsWord(result.paid)} на ${formatMoney(result.total, "TJS")}`);
    } catch (error) {
      setBatchError(reasonOf(error));
    } finally {
      setBatchPaying(false);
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
      announceDone(`Строка ${[nameOf(deleteRow), periodLabel(deleteRow.period)].filter(Boolean).join(" · ")} удалена`);
    } catch (error) {
      setDeleteError(reasonOf(error));
    } finally {
      setDeleting(false);
    }
  }

  const scoped = state.payroll.filter((row) => (!range.from || row.period.slice(0, 7) >= range.from.slice(0, 7)) && (!range.to || row.period.slice(0, 7) <= range.to.slice(0, 7)));
  const rows = scoped.filter((row) => tab === "all" || (tab === "paid") === row.paid).sort((a, b) => nameOf(a).localeCompare(nameOf(b), "ru"));
  const adjustNet = adjustFigures ? payrollNet(adjustFigures) : 0;
  const adjustSalary = adjustRow ? (adjustRow.employeeSalaryTjs ?? employeeById(state, adjustRow.employeeId)?.salaryTjs ?? null) : null;
  const salaryMoved = adjustRow !== null && adjustSalary !== null && Math.abs(adjustSalary - adjustRow.baseSalary) > 0.004;

  const columns: DataColumn<PayrollRow>[] = [
    {
      id: "employee",
      header: "Сотрудник", card: "title",
      sortValue: (row) => nameOf(row),
      cell: (row) => nameOf(row) || "—",
    },
    {
      id: "period",
      header: "Период", card: "sub",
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
      header: "К выплате", card: "value",
      numeric: true,
      sortValue: (row) => payrollNet(row),
      footer: (items) => formatMoney(sum2(items.map((row) => payrollNet(row))), "TJS"),
      cell: (row) => <Money value={payrollNet(row)} currency="TJS" />,
    },
    {
      id: "status",
      header: "Статус",
      card: "value",
      sortValue: (row) => (row.paid ? 1 : 0),
      exportValue: (row) => (row.paid ? "Выплачено" : "Не выплачено"),
      cell: (row) => <Badge tone={row.paid ? "sold" : "neutral"}>{row.paid ? "Выплачено" : "Не выплачено"}</Badge>,
    },
    {
      id: "actions",
      header: "Действия",
      card: "actions",
      width: "190px",
      // Главное действие на виду, редкие — в меню: строка остаётся в одну линию.
      cell: (row) => {
        const editable = !row.paid && can.edit && live;
        const items: MenuItem[] = [
          ...(editable ? [{ label: "Изменить", onSelect: () => openAdjust(row) }] : []),
          ...(can.export ? [{ label: "Печать листка", onSelect: () => printSlip(row) }] : []),
          ...(editable
            ? [
                {
                  label: "Удалить",
                  tone: "danger" as const,
                  onSelect: () => {
                    setDeleteRow(row);
                    setDeleteError("");
                  },
                },
              ]
            : []),
        ];
        return (
          <span className="inline-flex items-center gap-1.5">
            {!row.paid && can.edit ? (
              <Button className="h-11 px-2.5 md:h-7" onClick={() => (live ? openPay(row) : void run(actions.payPayroll(row.id)))}>
                Выплатить
              </Button>
            ) : null}
            <ActionMenu items={items} className="h-11 px-2 text-[12px] md:h-7" />
          </span>
        );
      },
    },
  ];

  function exportCsv() {
    downloadCsv("ведомость.csv", [
      ["Сотрудник", "Период", "Оклад", "Премия", "Аванс", "Удержание", "К выплате", "Статус"],
      ...rows.map((row) => [
        nameOf(row),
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
    const lines: [string, string][] = [
      ["Сотрудник", nameOf(row) || "—"],
      ["Период", periodLabel(row.period)],
      ["Оклад", formatMoney(row.baseSalary, "TJS")],
      ["Премия", formatMoney(row.bonus, "TJS")],
      ["Аванс", formatMoney(row.advance, "TJS")],
      ["Удержание", formatMoney(row.deduction, "TJS")],
      ["К выплате", formatMoney(payrollNet(row), "TJS")],
      ["Статус", row.paid ? "Выплачено" : "Не выплачено"],
    ];
    const body = lines.map(([label, value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join("");
    return `<h1>Расчётный листок</h1><table><tbody>${body}</tbody></table>
<p style="margin-top:18px">Сотрудник ____________________&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Бухгалтер ____________________</p>`;
  }

  function printSlip(row: PayrollRow) {
    const name = nameOf(row) || "Сотрудник";
    openPrint(`Расчётный листок ${name}`, slipHtml(row), { kind: "payroll", id: row.id });
  }

  function printRegister() {
    const body = rows
      .map(
        (row) =>
          `<tr><td>${escapeHtml(nameOf(row) || "—")}</td><td>${escapeHtml(periodLabel(row.period))}</td><td class="num right">${escapeHtml(formatMoney(row.baseSalary, "TJS"))}</td><td class="num right">${escapeHtml(formatMoney(row.bonus, "TJS"))}</td><td class="num right">${escapeHtml(formatMoney(row.advance, "TJS"))}</td><td class="num right">${escapeHtml(formatMoney(row.deduction, "TJS"))}</td><td class="num right">${escapeHtml(formatMoney(payrollNet(row), "TJS"))}</td><td>${row.paid ? "Выплачено" : "Не выплачено"}</td></tr>`,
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

  const accrueBlocked = preview !== null && preview.fresh.length === 0;

  return (
    <>
      <PageHeader
        title="Ведомость"
        actions={
          live && (can.create || can.edit) ? (
            <>
              {can.create ? (
                <Button variant="primary" onClick={openAccrue}>
                  Начислить
                </Button>
              ) : null}
              {can.edit ? <ActionMenu items={[{ label: "Выплатить ведомость за месяц", onSelect: openBatch, disabled: openPeriods.length === 0 }]} /> : null}
            </>
          ) : null
        }
      />
      <div className="page-controls">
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
      </div>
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
        }}
        footer={
          <>
            <Button disabled={accruing} onClick={() => setAccrueOpen(false)}>
              Отмена
            </Button>
            <Button variant="primary" disabled={accruing || accrueBlocked} onClick={() => void accrue()}>
              {accruing ? "Начисляю…" : "Начислить"}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <TextField
            label="Месяц"
            type="month"
            value={period}
            max={state.today.slice(0, 7)}
            error={periodError}
            onChange={(event) => {
              setPeriod(event.target.value);
              setPeriodError("");
              setAccrueError("");
            }}
          />
          {preview ? (
            preview.fresh.length > 0 ? (
              <div className="grid gap-2 text-[13px]">
                <p className="text-ink">
                  Будет начислено за {periodLabel(preview.period)}: {preview.fresh.length} {rowsWord(preview.fresh.length)} на{" "}
                  <span className="num font-medium">{formatMoney(preview.total, "TJS")}</span>
                </p>
                <ul className="max-h-48 divide-y divide-line overflow-y-auto rounded-ctl border border-line">
                  {preview.fresh.map((row) => (
                    <li key={row.employeeId} className="flex items-baseline justify-between gap-3 px-3 py-1.5">
                      <span className="min-w-0 truncate">{row.fullName}</span>
                      <span className="num shrink-0 text-secondary">{formatMoney(row.salaryTjs, "TJS")}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-[13px] text-ink">
                {preview.existing > 0
                  ? `Все сотрудники с окладом уже в ведомости за ${periodLabel(preview.period)}.`
                  : "Нет работающих сотрудников с окладом: оклад задаётся в разделе «Сотрудники»."}
              </p>
            )
          ) : previewError ? (
            <Alert>{previewError}</Alert>
          ) : null}
          {preview && preview.existing > 0 && preview.fresh.length > 0 ? (
            <p className="text-[12px] leading-5 text-secondary">
              Уже в ведомости за этот месяц: {preview.existing} {rowsWord(preview.existing)} — они не меняются.
            </p>
          ) : null}
          {preview && preview.withoutSalary.length > 0 ? (
            <p className="text-[12px] leading-5 text-secondary">
              Без оклада строку не получат: {someNames(preview.withoutSalary)}. Оклад задаётся в разделе «Сотрудники».
            </p>
          ) : null}
          <p className="text-[12px] leading-5 text-secondary">Премии, авансы и удержания — кнопкой «Изменить» в строке после начисления.</p>
          {accrueError ? <Alert>{accrueError}</Alert> : null}
        </div>
      </Modal>

      <Modal
        open={Boolean(adjustRow)}
        title={adjustRow ? `Изменить · ${nameOf(adjustRow) || "строка ведомости"}` : "Изменить строку"}
        onClose={() => {
          if (adjusting) return;
          setAdjustRow(null);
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
            {salaryMoved && adjustSalary !== null ? (
              <p className="text-[12px] leading-5 text-secondary">
                В карточке сотрудника оклад теперь <span className="num">{formatMoney(adjustSalary, "TJS")}</span>. Строка начислена по
                прежнему: чтобы пересчитать, удалите её и начислите месяц заново.
              </p>
            ) : null}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <NumberField label="Премия, с." value={adjustValues.bonus} error={adjustErrors.bonus ?? (adjustOver?.key === "bonus" ? adjustOver.text : undefined)} onChange={(event) => patchAdjust("bonus", event.target.value)} autoComplete="off" />
              <NumberField label="Аванс, с." value={adjustValues.advance} error={adjustErrors.advance ?? (adjustOver?.key === "advance" ? adjustOver.text : undefined)} onChange={(event) => patchAdjust("advance", event.target.value)} autoComplete="off" />
              <NumberField label="Удержание, с." value={adjustValues.deduction} error={adjustErrors.deduction ?? (adjustOver?.key === "deduction" ? adjustOver.text : undefined)} onChange={(event) => patchAdjust("deduction", event.target.value)} autoComplete="off" />
            </div>
            <p className="text-[13px] text-secondary">
              К выплате: <span className={`num font-medium ${adjustNet < 0 ? "text-bad-ink" : "text-ink"}`}>{formatMoney(adjustNet, "TJS")}</span>
            </p>
            {adjustError ? <Alert>{adjustError}</Alert> : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(payRow)}
        title="Выплатить зарплату"
        onClose={() => {
          if (paying) return;
          setPayRow(null);
        }}
        footer={
          <>
            <Button disabled={paying} onClick={() => setPayRow(null)}>
              Отмена
            </Button>
            <Button variant="primary" disabled={paying} onClick={() => void pay()}>
              {paying ? "Выплачиваю…" : "Выплатить"}
            </Button>
          </>
        }
      >
        {payRow ? (
          <div className="grid gap-3">
            <p className="text-[13px] text-ink">
              {nameOf(payRow) || "Сотрудник"} · {periodLabel(payRow.period)}
            </p>
            <p className="text-[13px] text-secondary">
              К выплате: <span className="num font-medium text-ink">{formatMoney(payNet, "TJS")}</span>
            </p>
            <SelectField
              label="Счёт выплаты"
              value={payAccountId}
              placeholder={bankAccounts.length ? "Выберите счёт" : "Нет банковского счёта TJS"}
              error={payFieldError || payShort || undefined}
              hint={payAccount ? `После выплаты останется ${formatMoney(payAccount.balance - payNet, "TJS")}` : undefined}
              onChange={(event) => {
                setPayAccountId(event.target.value);
                setPayFieldError("");
              }}
            >
              {bankAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {formatMoney(account.balance, "TJS")}
                </option>
              ))}
            </SelectField>
            <p className="text-[12px] leading-5 text-secondary">
              Сумма спишется с расчётного счёта и попадёт в кассу расходом «Зарплата». Выплаченную строку изменить нельзя; если
              выплату надо отменить, ликвидируйте её ордер в «Кассе» — строка снова станет невыплаченной.
            </p>
            {payError ? <Alert>{payError}</Alert> : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={batchOpen}
        title="Выплатить ведомость за месяц"
        onClose={() => {
          if (batchPaying) return;
          setBatchOpen(false);
        }}
        footer={
          <>
            <Button disabled={batchPaying} onClick={() => setBatchOpen(false)}>
              Отмена
            </Button>
            <Button variant="primary" disabled={batchPaying} onClick={() => void payBatch()}>
              {batchPaying ? "Выплачиваю…" : batch.payable.length > 0 ? `Выплатить ${formatMoney(batch.total, "TJS")}` : "Выплатить"}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <SelectField
            label="Месяц"
            value={batchPeriod}
            placeholder={openPeriods.length ? "Выберите месяц" : "Невыплаченных строк нет"}
            error={batchErrors.period}
            onChange={(event) => {
              setBatchPeriod(event.target.value);
              setBatchErrors({});
              setBatchError("");
            }}
          >
            {openPeriods.map((value) => {
              const month = payrollPayable(state.payroll, value);
              return (
                <option key={value} value={value}>
                  {periodLabel(value)} · {month.payable.length} {rowsWord(month.payable.length)} · {formatMoney(month.total, "TJS")}
                </option>
              );
            })}
          </SelectField>
          <SelectField
            label="Счёт выплаты"
            value={batchAccountId}
            placeholder={bankAccounts.length ? "Выберите счёт" : "Нет банковского счёта TJS"}
            error={batchErrors.accountId || batchShort || undefined}
            hint={batchAccount && batch.total > 0 ? `После выплаты останется ${formatMoney(batchAccount.balance - batch.total, "TJS")}` : undefined}
            onChange={(event) => {
              setBatchAccountId(event.target.value);
              setBatchErrors((prev) => ({ ...prev, accountId: undefined }));
              setBatchError("");
            }}
          >
            {bankAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name} · {formatMoney(account.balance, "TJS")}
              </option>
            ))}
          </SelectField>
          {batchRows.length > 0 ? (
            <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-ctl border border-line text-[13px]">
              {batchRows.map((row) => (
                <li key={row.id} className="flex items-baseline justify-between gap-3 px-3 py-1.5">
                  <span className="min-w-0 truncate">{nameOf(row) || "—"}</span>
                  <span className="num shrink-0">{formatMoney(payrollNet(row), "TJS")}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {batch.empty.length > 0 ? (
            <p className="text-[12px] leading-5 text-secondary">
              С нулевым итогом остаются невыплаченными: {someNames(batch.empty.map((row) => nameOf(row) || "—"))}.
            </p>
          ) : null}
          <p className="text-[12px] leading-5 text-secondary">
            На каждого сотрудника — свой расходный ордер «Зарплата». Если на счёте не хватит денег на всех, не выплачивается никто.
          </p>
          {batchError ? <Alert>{batchError}</Alert> : null}
        </div>
      </Modal>

      <Modal
        open={Boolean(deleteRow)}
        title="Удалить строку ведомости"
        onClose={() => {
          if (deleting) return;
          setDeleteRow(null);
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
              {nameOf(deleteRow) || "Сотрудник"} · {periodLabel(deleteRow.period)}
            </p>
            <p className="text-[12px] leading-5 text-secondary">
              Строка ещё не выплачена, поэтому её можно удалить. Начисление за месяц можно будет создать заново.
            </p>
            {deleteError ? <Alert>{deleteError}</Alert> : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
