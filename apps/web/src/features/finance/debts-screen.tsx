"use client";

import { useMemo, useState } from "react";
import { debtRows, formatDate, formatMoney, sum2, type DebtRow } from "@wedom/shared";
import { Badge, Button, DataTable, FilterBar, KpiGrid, Modal, NumberField, PageHeader, PeriodFilter, SelectField, Tabs, TextField, type DataColumn } from "@wedom/ui";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { formatStatAmount, formatStatInt, usePublishHeaderStats } from "@/lib/header-stats";
import { useCan } from "@/lib/permissions";
import { downloadCsv } from "./csv";
import { parseAmount } from "./convert";
import { Count, Money, Percent, PhoneLinks } from "./display";
import { formatCurrencyTotals, formatCount } from "./labels";

const PAYMENT_TYPES = [
  { id: "installment", label: "Очередной взнос" },
  { id: "full", label: "Полная оплата" },
  { id: "reserve", label: "Бронь" },
] as const;

export function DebtsScreen() {
  const state = useDemo();
  const [status, setStatus] = useState<"all" | DebtRow["status"]>("all");
  const [kind, setKind] = useState<string>("all");
  const [project, setProject] = useState("all");
  const [range, setRange] = useState({ from: "", to: "" });
  const allRows = debtRows(state).filter((row) => (!range.from || row.date >= range.from) && (!range.to || row.date <= range.to));
  const projects = useMemo(
    () => [...new Set(allRows.map((row) => row.projectName).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru")),
    [allRows],
  );
  // The filter only offers registers that the debt book actually produces, so it can never show an empty promise.
  const kindOptions = useMemo(
    () => [...new Set(allRows.map((row) => row.kind))].sort((a, b) => a.localeCompare(b, "ru")),
    [allRows],
  );
  const rows = allRows.filter((row) => {
    if (status !== "all" && row.status !== status) return false;
    if (kind !== "all" && row.kind !== kind) return false;
    if (project !== "all" && row.projectName !== project) return false;
    return true;
  });
  const overdue = rows.filter((row) => row.status === "overdue").length;
  const remainingUsd = sum2(rows.filter((row) => row.currency === "USD").map((row) => row.remaining));
  const remainingTjs = sum2(rows.filter((row) => row.currency === "TJS").map((row) => row.remaining));

  usePublishHeaderStats(
    [
      { label: "Всего задолженностей", value: formatStatInt(rows.length) },
      { label: "Просрочено", value: formatStatInt(overdue), tone: overdue > 0 ? "danger" : "default" },
      { label: "USD", value: formatStatAmount(remainingUsd), tone: "success" },
      { label: "TJS", value: formatStatAmount(remainingTjs), tone: "info" },
    ],
    "debts",
  );
  const kpi = (["USD", "TJS"] as const)
    .filter((currency) => rows.some((row) => row.currency === currency))
    .map((currency) => ({
      label: `Остаток, ${currency}`,
      value: formatMoney(sum2(rows.filter((row) => row.currency === currency).map((row) => row.remaining)), currency),
    }));
  const actions = useDemoActions();
  const canPay = useCan("income").create;
  const [payTarget, setPayTarget] = useState<DebtRow | null>(null);
  const [payDate, setPayDate] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payType, setPayType] = useState<(typeof PAYMENT_TYPES)[number]["id"]>("installment");
  const [payPurpose, setPayPurpose] = useState("");
  const [payError, setPayError] = useState("");
  const [paySaving, setPaySaving] = useState(false);

  function openPay(row: DebtRow) {
    const contract = state.contracts.find((item) => item.id === row.id);
    setPayTarget(row);
    setPayDate(state.today);
    setPayAmount(String(row.dueNow > 0 ? row.dueNow : row.remaining));
    setPayType("installment");
    setPayPurpose(`Взнос по договору ${contract?.number ?? ""}`.trim());
    setPayError("");
  }

  function closePay() {
    if (paySaving) return;
    setPayTarget(null);
    setPayError("");
  }

  async function submitPay() {
    if (!payTarget || paySaving) return;
    const amount = parseAmount(payAmount);
    if (!payDate) return setPayError("Укажите дату");
    if (!(amount > 0)) return setPayError("Укажите сумму больше нуля");
    if (amount > payTarget.remaining + 0.001) {
      return setPayError(`Сумма больше остатка по договору: ${formatMoney(payTarget.remaining, payTarget.currency)}`);
    }
    if (!payPurpose.trim()) return setPayError("Укажите назначение");
    setPaySaving(true);
    const result = await actions.postPayment({
      contractId: payTarget.id,
      amount,
      paidAt: payDate,
      paymentType: payType,
      purpose: payPurpose.trim(),
    });
    setPaySaving(false);
    if (!result.ok) {
      setPayError(result.reason);
      return;
    }
    setPayTarget(null);
  }

  const columns: DataColumn<DebtRow>[] = [
    {
      id: "status",
      header: "Статус",
      width: "120px",
      sortValue: (row) => row.status,
      cell: (row) => (row.status === "overdue" ? <Badge tone="overdue">Просрочен</Badge> : <Badge tone="neutral">Открыт</Badge>),
    },
    {
      id: "date",
      header: "Срок",
      width: "104px",
      sortValue: (row) => row.date,
      cell: (row) => <span className="num whitespace-nowrap">{formatDate(row.date)}</span>,
    },
    { id: "project", header: "ЖК", sortValue: (row) => row.projectName, cell: (row) => row.projectName || "—" },
    { id: "who", header: "Контрагент", sortValue: (row) => row.counterparty, cell: (row) => row.counterparty || "—" },
    {
      id: "phone",
      header: "Телефон",
      width: "240px",
      sortValue: (row) => row.phone,
      cell: (row) => <PhoneLinks phone={row.phone} />,
    },
    { id: "kind", header: "Тип", width: "120px", sortValue: (row) => row.kind, cell: (row) => row.kind },
    { id: "currency", header: "Валюта", width: "72px", sortValue: (row) => row.currency, cell: (row) => row.currency },
    {
      id: "amount",
      header: "Сумма",
      numeric: true,
      sortValue: (row) => row.amount,
      footer: (items) => formatCurrencyTotals(items.map((row) => ({ currency: row.currency, amount: row.amount }))),
      cell: (row) => <Money value={row.amount} currency={row.currency} />,
    },
    {
      id: "paid",
      header: "Оплата",
      numeric: true,
      sortValue: (row) => row.paid,
      footer: (items) => formatCurrencyTotals(items.map((row) => ({ currency: row.currency, amount: row.paid }))),
      cell: (row) => <Money value={row.paid} currency={row.currency} />,
    },
    {
      id: "percent",
      header: "%",
      numeric: true,
      width: "80px",
      sortValue: (row) => row.paidPercent,
      cell: (row) => <Percent value={row.paidPercent} />,
    },
    {
      id: "deviation",
      header: "Отклонение",
      numeric: true,
      sortValue: (row) => row.deviation,
      cell: (row) => <Money value={row.deviation} currency={row.currency} />,
    },
    {
      id: "days",
      header: "Дни",
      numeric: true,
      width: "72px",
      sortValue: (row) => row.days,
      cell: (row) => <Count value={row.days} />,
    },
    {
      id: "due",
      header: "К оплате",
      numeric: true,
      sortValue: (row) => row.dueNow,
      footer: (items) => formatCurrencyTotals(items.map((row) => ({ currency: row.currency, amount: row.dueNow }))),
      cell: (row) => <Money value={row.dueNow} currency={row.currency} />,
    },
    {
      id: "left",
      header: "Остаток",
      numeric: true,
      sortValue: (row) => row.remaining,
      footer: (items) => formatCurrencyTotals(items.map((row) => ({ currency: row.currency, amount: row.remaining }))),
      cell: (row) => <Money value={row.remaining} currency={row.currency} />,
    },
    ...(canPay
      ? [
          {
            id: "pay",
            header: "Оплата",
            width: "110px",
            cell: (row: DebtRow) =>
              row.kind === "дольщик" ? (
                <Button variant="secondary" className="h-11 px-2 md:h-7" onClick={() => openPay(row)}>
                  Принять
                </Button>
              ) : (
                "—"
              ),
          } satisfies DataColumn<DebtRow>,
        ]
      : []),
  ];

  function exportCsv() {
    downloadCsv("дебиторка.csv", [
      ["Статус", "Срок", "ЖК", "Контрагент", "Телефон", "Тип", "Валюта", "Сумма", "Оплата", "%", "Отклонение", "Дни", "К оплате", "Остаток"],
      ...rows.map((row) => [
        row.status === "overdue" ? "Просрочен" : "Открыт",
        formatDate(row.date),
        row.projectName,
        row.counterparty,
        row.phone,
        row.kind,
        row.currency,
        formatMoney(row.amount, row.currency),
        formatMoney(row.paid, row.currency),
        formatMoney(row.paidPercent),
        formatMoney(row.deviation, row.currency),
        formatCount(row.days),
        formatMoney(row.dueNow, row.currency),
        formatMoney(row.remaining, row.currency),
      ]),
    ]);
  }

  return (
    <>
      <PageHeader
        title="Дебиторка"
        description="Долги дольщиков и поставщиков. Срок — ближайший просроченный или следующий взнос, у поставщиков — дата накладной. К оплате — сумма просрочки, иначе ближайший взнос или остаток."
        actions={<Button onClick={exportCsv}>CSV</Button>}
      />
      {rows.length > 0 ? <KpiGrid items={[...kpi, { label: "Просрочено", value: formatCount(overdue), hint: "строк" }]} /> : null}
      <Tabs
        tabs={[
          { id: "all", label: "Все", count: allRows.length },
          { id: "overdue", label: "Просрочены", count: allRows.filter((row) => row.status === "overdue").length },
          { id: "open", label: "Открытые", count: allRows.filter((row) => row.status === "open").length },
        ]}
        value={status}
        onChange={(id) => setStatus(id as "all" | DebtRow["status"])}
      />
      <FilterBar>
        <PeriodFilter today={state.today} from={range.from} to={range.to} onChange={setRange} />
        <SelectField label="Тип" className="w-44" value={kind} onChange={(event) => setKind(event.currentTarget.value)}>
          <option value="all">Все типы</option>
          {kindOptions.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </SelectField>
        <SelectField label="ЖК" className="w-52" value={project} onChange={(event) => setProject(event.currentTarget.value)}>
          <option value="all">Все ЖК</option>
          {projects.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </SelectField>
      </FilterBar>
      <DataTable rows={rows} columns={columns} getRowId={(row) => row.id} empty="Нет долгов" />

      <Modal
        open={Boolean(payTarget)}
        title={payTarget ? `Оплата · ${payTarget.counterparty}` : "Оплата"}
        onClose={closePay}
        footer={
          <>
            <Button onClick={closePay} disabled={paySaving}>
              Отмена
            </Button>
            <Button variant="primary" type="submit" form="debt-payment-form" disabled={paySaving}>
              {paySaving ? "Провожу…" : "Принять оплату"}
            </Button>
          </>
        }
      >
        {payTarget ? (
          <form
            id="debt-payment-form"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              void submitPay();
            }}
          >
            <div className="text-[13px] leading-5 text-secondary sm:col-span-2">
              {payTarget.projectName || "без объекта"} · остаток{" "}
              <span className="num text-ink">{formatMoney(payTarget.remaining, payTarget.currency)}</span>
              {payTarget.days > 0 ? ` · просрочка ${formatCount(payTarget.days)} дн.` : ""}
            </div>
            <TextField label="Дата" type="date" value={payDate} onChange={(event) => setPayDate(event.currentTarget.value)} />
            <NumberField label="Сумма" value={payAmount} onChange={(event) => setPayAmount(event.currentTarget.value)} autoFocus />
            <SelectField
              label="Тип оплаты"
              value={payType}
              onChange={(event) => {
                const value = event.currentTarget.value;
                if (PAYMENT_TYPES.some((item) => item.id === value)) setPayType(value as typeof payType);
              }}
            >
              {PAYMENT_TYPES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </SelectField>
            <TextField label="Назначение" value={payPurpose} onChange={(event) => setPayPurpose(event.currentTarget.value)} />
            <p className="text-[12px] leading-5 text-secondary sm:col-span-2">
              Платёж зачисляется в договор и автоматически проводится приходным кассовым ордером на счёт в валюте договора.
            </p>
            {payError ? (
              <p className="border border-bad bg-bad-bg px-2 py-1.5 text-[13px] text-bad-ink sm:col-span-2" style={{ borderRadius: 2 }} role="alert">
                {payError}
              </p>
            ) : null}
          </form>
        ) : null}
      </Modal>
    </>
  );
}
