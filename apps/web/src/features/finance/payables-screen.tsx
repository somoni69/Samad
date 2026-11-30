"use client";

import { useState } from "react";
import { API_URL } from "@/lib/api-client";
import { accountById, counterpartyById, formatDate, formatMoney, payableRows } from "@wedom/shared";
import { Alert, ActionMenu, Button, DataTable, Modal, NumberField, PageHeader, SelectField, TextField, focusFirstInvalid, type DataColumn } from "@wedom/ui";
import { useDataMode } from "@/lib/data-mode";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { downloadCsv } from "./csv";
import { amountInput, amountInputProblem } from "./convert";
import { Money, PhoneLinks } from "./display";
import { formatCurrencyTotals } from "./labels";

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
  const [payErrors, setPayErrors] = useState<{ date?: string; account?: string; amount?: string; purpose?: string }>({});
  const clearPay = (key: "date" | "account" | "amount" | "purpose") => setPayErrors((prev) => ({ ...prev, [key]: undefined }));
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
    setPayErrors({});
  }

  function closePay() {
    if (paySaving) return;
    setPayTarget(null);
    setPayError("");
  }

  async function submitPay() {
    if (!payTarget || paySaving) return;
    const amount = amountInput(payAmount);
    const found: { date?: string; account?: string; amount?: string; purpose?: string } = {};
    if (!payDate) found.date = "Укажите дату";
    else if (payDate > state.today) found.date = "Дата ордера не может быть в будущем";
    if (!payAccount) found.account = payAccounts.length ? "Выберите счёт" : `Нет счёта в ${payTarget.currency}`;
    const format = payAmount.trim() ? amountInputProblem(payAmount) : "Укажите сумму";
    if (format) found.amount = format;
    else if (!(amount > 0)) found.amount = "Сумма должна быть больше нуля";
    else if (amount > payTarget.remaining + 0.001) found.amount = `Больше остатка по накладной: ${formatMoney(payTarget.remaining, payTarget.currency)}`;
    // Расход больше остатка счёта сервер отклонит — форма говорит это у поля заранее.
    else if (payAccount && payAccount.balance < amount - 0.001) found.amount = `На счёте «${payAccount.name}» ${formatMoney(payAccount.balance, payAccount.currency)}`;
    if (!payPurpose.trim()) found.purpose = "Укажите назначение";
    if (Object.values(found).some(Boolean)) {
      setPayErrors(found);
      focusFirstInvalid();
      return;
    }
    if (!payAccount) return;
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
        <span onClick={(event) => event.stopPropagation()}>
          <ActionMenu
            label="Скачать"
            className="h-11 px-2 text-[12px] md:h-7"
            items={[
              { label: "PDF", onSelect: () => openAct(row.counterpartyId, actMonth, "pdf", setActError) },
              { label: "Word (DOCX)", onSelect: () => openAct(row.counterpartyId, actMonth, "docx", setActError) },
            ]}
          />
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
        <span className="num min-w-36 px-2 text-center text-[13px] font-medium text-ink" title={`Акт сверки строится на конец выбранного месяца (${MONTH_NAMES[Number(actMonth.slice(5)) - 1]} ${actMonth.slice(0, 4)})`}>{month ? `${MONTH_NAMES[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}` : "Все месяцы"}</span>
        <Button variant="secondary" className="min-w-11" aria-label="Следующий месяц" onClick={() => setMonth(shiftMonth(actMonth, 1))}>
          ›
        </Button>
        <Button variant={month ? "secondary" : "primary"} onClick={() => setMonth(null)}>
          Все
        </Button>
      </div>
      {actError ? <p className="mb-2 text-[12px] text-bad-ink" role="alert">{actError}</p> : null}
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
            noValidate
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
            <TextField label="Дата" type="date" value={payDate} max={state.today} error={payErrors.date} onChange={(event) => { setPayDate(event.currentTarget.value); clearPay("date"); }} />
            <SelectField label="Счёт" value={payAccountId} error={payErrors.account} onChange={(event) => { setPayAccountId(event.currentTarget.value); clearPay("account"); clearPay("amount"); }}>
              {payAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {formatMoney(account.balance, account.currency)}
                </option>
              ))}
            </SelectField>
            <NumberField label="Сумма" value={payAmount} error={payErrors.amount} onChange={(event) => { setPayAmount(event.currentTarget.value); clearPay("amount"); }} autoComplete="off" autoFocus />
            <TextField label="Назначение" value={payPurpose} error={payErrors.purpose} onChange={(event) => { setPayPurpose(event.currentTarget.value); clearPay("purpose"); }} />
            <p className="text-[12px] leading-5 text-secondary sm:col-span-2">
              Проводится расходный кассовый ордер. Оплата уменьшает долг от старших накладных поставщика в той же валюте.
            </p>
            {!payAccounts.length ? (
              <p className="text-[12px] leading-5 text-bad-ink sm:col-span-2" role="alert">
                Нет счёта в {payTarget.currency}. Заведите кассу или счёт в этой валюте.
              </p>
            ) : null}
            {payError ? (
              <Alert className="sm:col-span-2">
                {payError}
              </Alert>
            ) : null}
          </form>
        ) : null}
      </Modal>
    </>
  );
}
