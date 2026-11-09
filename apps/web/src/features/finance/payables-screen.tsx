"use client";

import { useState } from "react";
import { API_URL } from "@/lib/api-client";
import { accountById, counterpartyById, currentRate, DEFAULT_USD_TO_TJS, formatDate, formatMoney, payableRows, round2, sum2 } from "@wedom/shared";
import { Button, DataTable, KpiGrid, Modal, NumberField, PageHeader, SelectField, TextField, type DataColumn } from "@wedom/ui";
import { formatStatAmount, formatStatInt, usePublishHeaderStats } from "@/lib/header-stats";
import { useDataMode } from "@/lib/data-mode";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { downloadCsv } from "./csv";
import { parseAmount } from "./convert";
import { Money, PhoneLinks } from "./display";
import { formatCurrencyTotals, formatCount } from "./labels";

type Payable = ReturnType<typeof payableRows>[number];

const MONTH_NAMES = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];

function shiftMonth(month: string, delta: number) {
  const [year, number] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, number - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function openAct(counterpartyId: string, month: string, format: "pdf" | "docx", onError: (message: string) => void) {
  try {
    const response = await fetch(`${API_URL}/documents/reconciliation/${encodeURIComponent(counterpartyId)}?format=${format}&period=${month}`, { credentials: "include" });
    if (!response.ok) throw new Error(String(response.status));
    const url = URL.createObjectURL(await response.blob());
    if (format === "pdf") window.open(url, "_blank", "noopener");
    else {
      const link = document.createElement("a");
      link.href = url;
      link.download = `akt-sverki-${month}.docx`;
      link.click();
    }
    onError("");
  } catch {
    onError("Акт доступен при работе через API. Войдите заново или проверьте сервер.");
  }
}

export function PayablesScreen() {
  const state = useDemo();
  const [month, setMonth] = useState<string | null>(null);
  const [actError, setActError] = useState("");
  const actMonth = month ?? state.today.slice(0, 7);
  const rows = payableRows(state).filter((row) => !month || row.date.startsWith(month)).slice().sort((a, b) => b.date.localeCompare(a.date) || a.supplier.localeCompare(b.supplier, "ru"));
  const rate = currentRate(state)?.buyUsdToTjs ?? 10.85;
  const toTjs = (amount: number, currency: "USD" | "TJS") => (currency === "TJS" ? amount : round2(amount * rate));
  const actions = useDemoActions();
  const canPay = useCan("cashbox").create;
  const live = useDataMode() === "live";
  // Кредиторка растёт из накладных склада: без права на склад начислений просто нет, и фраза «нет долгов
  // поставщикам» была бы неправдой — так видит главбух, которому открыли «Кредиторку», но не открыли «Склад».
  const warehouseCan = useCan("warehouse");
  const noInvoices = live && !warehouseCan.view;
  const [payTarget, setPayTarget] = useState<Payable | null>(null);
  const [payAccountId, setPayAccountId] = useState("");
  const [payDate, setPayDate] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payPurpose, setPayPurpose] = useState("");
  const [payError, setPayError] = useState("");
  const [paySaving, setPaySaving] = useState(false);
  // An order in somoni cannot leave a dollar account: the cash engine refuses the mismatch, so only matching accounts are offered.
  const payAccounts = payTarget ? state.accounts.filter((account) => account.currency === payTarget.currency) : [];
  const payAccount = accountById(state, payAccountId);

  function openPay(row: Payable) {
    const account = state.accounts.find((item) => item.currency === row.currency);
    setPayTarget(row);
    setPayAccountId(account?.id ?? "");
    setPayDate(state.today);
    setPayAmount(String(row.remaining));
    setPayPurpose(`Оплата накладной ${row.number} (${row.supplierDoc})`);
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
    if (!payAccount) return setPayError("Выберите счёт");
    if (!(amount > 0)) return setPayError("Укажите сумму больше нуля");
    if (amount > payTarget.remaining + 0.001) {
      return setPayError(`Остаток по накладной — ${formatMoney(payTarget.remaining, payTarget.currency)}`);
    }
    if (!payPurpose.trim()) return setPayError("Укажите назначение");
    setPaySaving(true);
    const result = await actions.postCash({
      type: "expense",
      accountId: payAccount.id,
      projectId: payTarget.projectId || undefined,
      counterpartyId: payTarget.counterpartyId,
      amount,
      currency: payTarget.currency,
      purpose: payPurpose.trim(),
      txDate: payDate,
    });
    setPaySaving(false);
    if (!result.ok) {
      setPayError(result.reason);
      return;
    }
    setPayTarget(null);
  }

  usePublishHeaderStats(
    [
      { label: "Кол-во", value: formatStatInt(rows.length) },
      { label: "Начислено", value: formatStatAmount(sum2(rows.map((row) => toTjs(row.amount, row.currency)))), tone: "info" },
      { label: "Оплачено", value: formatStatAmount(sum2(rows.map((row) => toTjs(row.paid, row.currency)))), tone: "success" },
      {
        label: "Мы должны",
        value: formatStatAmount(sum2(rows.map((row) => toTjs(row.remaining, row.currency)))),
        tone: sum2(rows.map((row) => toTjs(row.remaining, row.currency))) > 0 ? "danger" : "default",
      },
    ],
    "payables",
  );
  const kpi = (["USD", "TJS"] as const)
    .filter((currency) => rows.some((row) => row.currency === currency))
    .map((currency) => ({
      label: `К оплате, ${currency}`,
      value: formatMoney(sum2(rows.filter((row) => row.currency === currency).map((row) => row.remaining)), currency),
    }));

  const columns: DataColumn<Payable>[] = [
    { id: "supplier", header: "Поставщик", pin: true, card: "title", sortValue: (row) => row.supplier, cell: (row) => row.supplier || "—" },
    { id: "project", header: "Объект", card: "sub", sortValue: (row) => row.projectName, cell: (row) => row.projectName || "—" },
    {
      id: "date",
      header: "Дата", card: "value",
      width: "104px",
      sortValue: (row) => row.date,
      cell: (row) => <span className="num whitespace-nowrap">{formatDate(row.date)}</span>,
    },
    {
      id: "doc",
      header: "№ документа",
      sortValue: (row) => row.supplierDoc,
      cell: (row) => (
        <span className="whitespace-nowrap" title={row.number}>
          {row.number} · {row.supplierDoc}
        </span>
      ),
    },
    { id: "currency", header: "Валюта", hideByDefault: true, width: "72px", sortValue: (row) => row.currency, cell: (row) => row.currency },
    {
      id: "amount",
      header: "Начислено",
      numeric: true,
      sortValue: (row) => row.amount,
      footer: (items) => formatCurrencyTotals(items.map((row) => ({ currency: row.currency, amount: row.amount }))),
      cell: (row) => <Money value={row.amount} currency={row.currency} />,
    },
    {
      id: "paid",
      header: "Оплачено",
      numeric: true,
      sortValue: (row) => row.paid,
      footer: (items) => formatCurrencyTotals(items.map((row) => ({ currency: row.currency, amount: row.paid }))),
      cell: (row) => <Money value={row.paid} currency={row.currency} />,
    },
    {
      id: "remaining",
      header: "Остаток", card: "value",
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
            width: "120px",
            cell: (row: Payable) =>
              row.remaining > 0 ? (
                <Button variant="secondary" className="h-11 px-2 md:h-7" onClick={() => openPay(row)}>
                  Оплатить
                </Button>
              ) : (
                "—"
              ),
          } satisfies DataColumn<Payable>,
        ]
      : []),
    {
      id: "act",
      header: "Акт сверки",
      width: "150px",
      cell: (row) => (
        <span className="flex gap-1" onClick={(event) => event.stopPropagation()}>
          <Button variant="secondary" className="h-11 px-2 md:h-7" onClick={() => openAct(row.counterpartyId, actMonth, "pdf", setActError)}>
            PDF
          </Button>
          <Button variant="secondary" className="h-11 px-2 md:h-7" onClick={() => openAct(row.counterpartyId, actMonth, "docx", setActError)}>
            DOCX
          </Button>
        </span>
      ),
    },
    {
      id: "phone",
      header: "Телефон", card: "value", hideByDefault: true,
      width: "240px",
      sortValue: (row) => counterpartyById(state, row.counterpartyId)?.phone ?? "",
      cell: (row) => <PhoneLinks phone={counterpartyById(state, row.counterpartyId)?.phone ?? ""} />,
    },
  ];

  function exportCsv() {
    downloadCsv("кредиторка.csv", [
      ["Поставщик", "Объект", "Дата", "№ накладной", "Документ поставщика", "Валюта", "Начислено", "Оплачено", "Остаток", "Телефон"],
      ...rows.map((row) => [
        row.supplier,
        row.projectName,
        formatDate(row.date),
        row.number,
        row.supplierDoc,
        row.currency,
        formatMoney(row.amount, row.currency),
        formatMoney(row.paid, row.currency),
        formatMoney(row.remaining, row.currency),
        counterpartyById(state, row.counterpartyId)?.phone ?? "",
      ]),
    ]);
  }

  return (
    <>
      <PageHeader title="Кредиторка" />
      <div className="mb-3 flex flex-wrap items-center gap-1" role="group" aria-label="Месяц">
        <Button variant="secondary" className="min-w-11" aria-label="Предыдущий месяц" onClick={() => setMonth(shiftMonth(actMonth, -1))}>
          ‹
        </Button>
        <span className="num min-w-36 px-2 text-center text-[13px] font-medium text-ink">{month ? `${MONTH_NAMES[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}` : "Все месяцы"}</span>
        <Button variant="secondary" className="min-w-11" aria-label="Следующий месяц" onClick={() => setMonth(shiftMonth(actMonth, 1))}>
          ›
        </Button>
        <Button variant={month ? "secondary" : "primary"} onClick={() => setMonth(null)}>
          Все
        </Button>
        <span className="ml-2 text-[12px] text-muted">Акт сверки строится на конец выбранного месяца ({MONTH_NAMES[Number(actMonth.slice(5)) - 1]} {actMonth.slice(0, 4)}).</span>
      </div>
      {actError ? <p className="mb-2 text-[12px] text-bad-ink" role="alert">{actError}</p> : null}
      {rows.length > 0 ? (
        <KpiGrid items={[...kpi, { label: "Накладных", value: formatCount(rows.length) }]} />
      ) : null}
      {noInvoices ? (
        <p className="mb-2 text-[12px] text-secondary" role="status">
          Долг считается по накладным склада, а раздел «Склад» вам не открыт. Начислений здесь не будет —
          цифры показаны только по оплатам, и судить по ним о задолженности нельзя.
        </p>
      ) : null}
      <DataTable
        moreItems={[{ label: "Скачать CSV", onSelect: exportCsv }]}
        rows={rows}
        columns={columns}
        getRowId={(row) => row.id}
        empty={noInvoices ? "Накладные не открыты" : "Нет долгов поставщикам"}
      />

      <Modal
        open={Boolean(payTarget)}
        title={payTarget ? `Оплата ${payTarget.number}` : "Оплата"}
        onClose={closePay}
        footer={
          <>
            <Button onClick={closePay} disabled={paySaving}>
              Отмена
            </Button>
            <Button variant="primary" type="submit" form="payable-form" disabled={!payAccounts.length || paySaving}>
              {paySaving ? "Провожу…" : "Провести РКО"}
            </Button>
          </>
        }
      >
        {payTarget ? (
          <form
            id="payable-form"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              void submitPay();
            }}
          >
            <div className="text-[13px] leading-5 text-secondary sm:col-span-2">
              {payTarget.supplier || "Поставщик"} · {payTarget.projectName || "без объекта"} · остаток{" "}
              <span className="num text-ink">{formatMoney(payTarget.remaining, payTarget.currency)}</span>
            </div>
            <TextField label="Дата" type="date" value={payDate} onChange={(event) => setPayDate(event.currentTarget.value)} />
            <SelectField label="Счёт" value={payAccountId} onChange={(event) => setPayAccountId(event.currentTarget.value)}>
              {payAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {account.currency}
                </option>
              ))}
            </SelectField>
            <NumberField label="Сумма" value={payAmount} onChange={(event) => setPayAmount(event.currentTarget.value)} autoFocus />
            <TextField label="Назначение" value={payPurpose} onChange={(event) => setPayPurpose(event.currentTarget.value)} />
            <p className="text-[12px] leading-5 text-secondary sm:col-span-2">
              Проводится расходный кассовый ордер. Оплата уменьшает долг от старших накладных поставщика в той же валюте.
            </p>
            {!payAccounts.length ? (
              <p className="text-[12px] leading-5 text-bad-ink sm:col-span-2" role="alert">
                Нет счёта в {payTarget.currency}. Заведите кассу или счёт в этой валюте.
              </p>
            ) : null}
            {payError ? (
              <p className="border border-bad bg-bad-bg px-2 py-1.5 text-[13px] text-bad-ink sm:col-span-2" style={{ borderRadius: "var(--r-ctl)" }} role="alert">
                {payError}
              </p>
            ) : null}
          </form>
        ) : null}
      </Modal>
    </>
  );
}
