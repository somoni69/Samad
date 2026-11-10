"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  blockById,
  clientById,
  contractFacts,
  formatDate,
  formatMoney,
  formatRate,
  projectById,
  sum2,
  toCsv,
  unitById,
  type Currency,
  type DemoState,
  type DocStatus,
  type PaymentType,
} from "@wedom/shared";
import { ActionMenu, Badge, Button, DataTable, Filters, Modal, NumberField, PageHeader, PeriodFilter, SelectField, Tabs, TextField, type DataColumn } from "@wedom/ui";
import { useCan } from "@/lib/permissions";
import { useFindTerm } from "@/lib/find-param";
import { formatStatAmount, formatStatInt, usePublishHeaderStats } from "@/lib/header-stats";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { Money } from "@/features/finance/display";
import { parseAmount } from "@/features/finance/convert";
import { DOC_LABEL, PAYMENT_LABEL } from "@/features/sales/labels";
import { OnlinePaymentsModal, useOnlineReviewCount } from "@/features/sales/online-payments";

type IncomeRow = {
  id: string;
  n: number;
  paidAt: string;
  projectName: string;
  blockName: string;
  unitNumber: string;
  clientName: string;
  paymentType: PaymentType;
  currency: Currency;
  amount: number;
  exchangeRate: number;
  amountUsd: number;
  amountTjs: number;
  purpose: string;
  status: DocStatus;
  reason: string | null;
};

export default function IncomePage() {
  const state = useDemo();
  const actions = useDemoActions();
  const can = useCan("income");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"" | DocStatus>("posted");
  // A Ctrl+K jump brings its term in and opens «Все»: a found payment can be a ликвидированный.
  const findTerm = useFindTerm();
  useEffect(() => {
    if (!findTerm) return;
    setSearch(findTerm);
    setStatus("");
  }, [findTerm]);
  const [paymentType, setPaymentType] = useState<"" | PaymentType>("");
  const [onlineOpen, setOnlineOpen] = useState(false);
  const onlineCount = useOnlineReviewCount();
  const [range, setRange] = useState({ from: "", to: "" });
  const [target, setTarget] = useState<IncomeRow | null>(null);
  const [reason, setReason] = useState("");
  const [liquidating, setLiquidating] = useState(false);
  const [liquidateError, setLiquidateError] = useState("");
  const [payOpen, setPayOpen] = useState(false);
  const [payContractId, setPayContractId] = useState("");
  const [payDate, setPayDate] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payPurpose, setPayPurpose] = useState("");
  const [payType, setPayType] = useState<PaymentType>("installment");
  const [payError, setPayError] = useState("");
  const [paySaving, setPaySaving] = useState(false);

  const openContracts = useMemo(
    () =>
      state.contracts
        .filter((contract) => contract.status !== "terminated")
        .map((contract) => ({ contract, facts: contractFacts(state, contract, state.today), client: clientById(state, contract.clientId) }))
        .filter((entry) => entry.facts.remaining > 0.005)
        .sort((a, b) => a.contract.number.localeCompare(b.contract.number, "ru")),
    [state],
  );
  const payEntry = openContracts.find((entry) => entry.contract.id === payContractId);

  function defaultsFor(contractId: string) {
    const entry = openContracts.find((item) => item.contract.id === contractId);
    if (!entry) return { amount: "", purpose: "Взнос по договору" };
    const suggested = entry.facts.overdue > 0 ? entry.facts.overdue : entry.facts.nextAmount > 0 ? entry.facts.nextAmount : entry.facts.remaining;
    return { amount: String(suggested), purpose: `Взнос по договору ${entry.contract.number}` };
  }

  function openPay() {
    const id = openContracts[0]?.contract.id ?? "";
    const defaults = defaultsFor(id);
    setPayContractId(id);
    setPayDate(state.today);
    setPayAmount(defaults.amount);
    setPayPurpose(defaults.purpose);
    setPayType("installment");
    setPayError("");
    setPayOpen(true);
  }

  function closePay() {
    if (paySaving) return;
    setPayOpen(false);
    setPayError("");
  }

  function selectContract(id: string) {
    const defaults = defaultsFor(id);
    setPayContractId(id);
    setPayAmount(defaults.amount);
    setPayPurpose(defaults.purpose);
    setPayError("");
  }

  async function submitPay() {
    if (!payEntry || paySaving) return;
    const amount = parseAmount(payAmount);
    if (!payDate) return setPayError("Укажите дату");
    if (!(amount > 0)) return setPayError("Укажите сумму больше нуля");
    if (amount > payEntry.facts.remaining + 0.001) {
      return setPayError(`Сумма больше остатка по договору: ${formatMoney(payEntry.facts.remaining, payEntry.contract.currency)}`);
    }
    if (!payPurpose.trim()) return setPayError("Укажите назначение");
    setPaySaving(true);
    const result = await actions.postPayment({
      contractId: payEntry.contract.id,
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
    setPayOpen(false);
  }

  const journal = useMemo(() => buildJournal(state), [state]);
  const rows = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("ru");
    const filtered = journal.filter((row) => {
      if (status && row.status !== status) return false;
      if (paymentType && row.paymentType !== paymentType) return false;
      if (range.from && row.paidAt.slice(0, 10) < range.from) return false;
      if (range.to && row.paidAt.slice(0, 10) > range.to) return false;
      if (!needle) return true;
      return `${row.clientName} ${row.unitNumber} ${row.purpose} ${row.projectName} ${row.blockName}`.toLocaleLowerCase("ru").includes(needle);
    });
    return filtered.map((row, index) => ({ ...row, n: index + 1 }));
  }, [journal, search, status, paymentType, range]);

  const liquidated = journal.filter((row) => row.status === "liquidated").length;
  // A liquidated payment moved no money, so it is never added to the register's totals, whatever tab is open.
  const filteredPosted = rows.filter((row) => row.status === "posted");
  const filteredUsd = sum2(filteredPosted.map((row) => row.amountUsd));
  const filteredTjs = sum2(filteredPosted.map((row) => row.amountTjs));

  usePublishHeaderStats(
    [
      { label: "Кол-во", value: formatStatInt(rows.length) },
      { label: "USD", value: formatStatAmount(filteredUsd), tone: "success" },
      { label: "TJS", value: formatStatAmount(filteredTjs), tone: "info" },
    ],
    "income",
  );

  const columns: DataColumn<IncomeRow>[] = [
    { id: "n", header: "N", hideByDefault: true, numeric: true, width: "56px", sortValue: (row) => row.n, cell: (row) => row.n },
    { id: "date", header: "Дата", card: "value", numeric: true, sortValue: (row) => row.paidAt, cell: (row) => formatDate(row.paidAt) },
    // ЖК и номер помещения — одна колонка: ЖК повторялся в каждой строке отдельным столбцом, и «Статус» уезжал за край ноутбука.
    {
      id: "unit",
      header: "Помещение",
      card: "sub",
      sortValue: (row) => `${row.projectName} ${String(row.unitNumber).padStart(6, "0")}`,
      exportValue: (row) => [row.projectName, row.unitNumber].filter(Boolean).join(" · "),
      cell: (row) =>
        row.unitNumber || row.projectName ? (
          <span className="whitespace-nowrap">
            {row.projectName ? <span className="text-secondary">{row.projectName} · </span> : null}
            <span className="num">{row.unitNumber || "—"}</span>
          </span>
        ) : (
          "—"
        ),
      footer: () => "Проведённые",
    },
    { id: "block", header: "Блок", hideByDefault: true, sortValue: (row) => row.blockName, cell: (row) => row.blockName || "—" },
    { id: "client", header: "ФИО", pin: true, card: "title", sortValue: (row) => row.clientName, cell: (row) => row.clientName || "—" },
    { id: "type", header: "Тип", sortValue: (row) => PAYMENT_LABEL[row.paymentType], cell: (row) => PAYMENT_LABEL[row.paymentType] },
    { id: "currency", header: "Валюта", hideByDefault: true, sortValue: (row) => row.currency, cell: (row) => row.currency },
    {
      id: "amount",
      header: "Сумма", card: "value",
      numeric: true,
      sortValue: (row) => row.amount,
      cell: (row) => <Money value={row.amount} currency={row.currency} />,
    },
    { id: "rate", header: "Курс", hideByDefault: true, numeric: true, sortValue: (row) => row.exchangeRate, cell: (row) => formatRate(row.exchangeRate) },
    {
      id: "usd",
      header: "USD",
      numeric: true,
      sortValue: (row) => row.amountUsd,
      cell: (row) => formatMoney(row.amountUsd, "USD"),
      footer: (current) => formatMoney(sum2(current.filter((row) => row.status === "posted").map((row) => row.amountUsd)), "USD"),
    },
    {
      id: "tjs",
      header: "TJS",
      numeric: true,
      sortValue: (row) => row.amountTjs,
      cell: (row) => formatMoney(row.amountTjs, "TJS"),
      footer: (current) => formatMoney(sum2(current.filter((row) => row.status === "posted").map((row) => row.amountTjs)), "TJS"),
    },
    {
      id: "purpose",
      header: "Назначение", hideByDefault: true,
      sortValue: (row) => row.purpose,
      cell: (row) => (
        <span className="block max-w-[220px] truncate" title={row.purpose}>
          {row.purpose}
        </span>
      ),
    },
    {
      id: "status",
      header: "Статус", card: "value",
      sortValue: (row) => row.status,
      cell: (row) => (
        <span className="inline-flex items-center gap-2" title={row.reason ?? undefined}>
          <Badge tone={row.status === "liquidated" ? "overdue" : "sold"}>{DOC_LABEL[row.status]}</Badge>
          {row.status === "posted" && can.liquidate ? (
            // Красная кнопка в каждой строке была самой широкой частью колонки: ликвидация — редкое действие, она в меню.
            <ActionMenu
              className="h-11 px-2 text-[12px] md:h-7"
              items={[
                {
                  label: "Ликвидировать",
                  tone: "danger",
                  onSelect: () => {
                    setTarget(row);
                    setReason("");
                    setLiquidateError("");
                  },
                },
              ]}
            />
          ) : null}
        </span>
      ),
    },
  ];

  function download() {
    const header = ["N", "Дата", "ЖК", "Блок", "№ помещения", "ФИО", "Тип", "Валюта", "Сумма", "Курс", "USD", "TJS", "Назначение", "Статус"];
    const body = rows.map((row) => [
      String(row.n),
      formatDate(row.paidAt),
      row.projectName,
      row.blockName,
      row.unitNumber,
      row.clientName,
      PAYMENT_LABEL[row.paymentType],
      row.currency,
      formatMoney(row.amount, row.currency),
      formatRate(row.exchangeRate),
      formatMoney(row.amountUsd, "USD"),
      formatMoney(row.amountTjs, "TJS"),
      row.purpose,
      DOC_LABEL[row.status],
    ]);
    const blob = new Blob([toCsv([header, ...body])], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `platezhi-${state.today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function closeLiquidation() {
    setTarget(null);
    setReason("");
    setLiquidateError("");
  }

  async function confirmLiquidation(event?: FormEvent) {
    event?.preventDefault();
    if (!target || !reason.trim() || liquidating) return;
    setLiquidating(true);
    const result = await actions.liquidatePayment(target.id, reason.trim());
    setLiquidating(false);
    if (!result.ok) {
      setLiquidateError(result.reason);
      return;
    }
    closeLiquidation();
  }

  return (
    <div>
      <PageHeader
        title="Платежи"
        actions={
          <>
            {can.create ? (
              <Button variant="primary" onClick={openPay} disabled={!openContracts.length}>
                Принять оплату
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => setOnlineOpen(true)}>
              Онлайн-оплаты · на разборе {onlineCount}
            </Button>
          </>
        }
      />
      <div className="page-controls">
      <Tabs
        variant="segmented"
        label="Статус платежа"
        tabs={[
          { id: "posted", label: "Успешные", count: journal.filter((row) => row.status === "posted").length },
          { id: "liquidated", label: "Ликвидированные", count: liquidated },
          { id: "", label: "Все", count: journal.length },
        ]}
        value={status}
        onChange={(id) => setStatus(id as "" | DocStatus)}
      />
      <Filters
        activeCount={(paymentType ? 1 : 0) + (range.from || range.to ? 1 : 0)}
        onReset={() => {
          setPaymentType("");
          setRange({ from: "", to: "" });
        }}
        primary={<TextField className="w-full md:w-64" aria-label="Поиск" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ФИО, помещение, назначение" />}
      >
        <SelectField label="Тип" value={paymentType} onChange={(event) => setPaymentType(event.target.value as "" | PaymentType)}>
          <option value="">Все</option>
          {(Object.keys(PAYMENT_LABEL) as PaymentType[]).map((item) => (
            <option key={item} value={item}>
              {PAYMENT_LABEL[item]}
            </option>
          ))}
        </SelectField>
        <PeriodFilter today={state.today} from={range.from} to={range.to} onChange={setRange} />
      </Filters>
      </div>
      <DataTable search={false} moreItems={can.export ? [{ label: "Скачать CSV", onSelect: download }] : undefined} rows={rows} columns={columns} getRowId={(row) => row.id} empty="Нет платежей" />
      <OnlinePaymentsModal open={onlineOpen} onClose={() => setOnlineOpen(false)} />
      <Modal
        open={Boolean(target)}
        title="Ликвидация платежа"
        onClose={closeLiquidation}
        footer={
          <>
            <Button onClick={closeLiquidation}>Отмена</Button>
            <Button variant="danger" type="submit" form="liquidate-payment" disabled={!reason.trim() || liquidating}>
              {liquidating ? "Ликвидирую…" : "Ликвидировать"}
            </Button>
          </>
        }
      >
        {target ? (
          <form id="liquidate-payment" className="flex flex-col gap-3" onSubmit={confirmLiquidation}>
            <p className="text-[13px] text-secondary">
              {target.clientName || "Клиент"} · <span className="num text-ink">{formatDate(target.paidAt)}</span> ·{" "}
              <span className="num text-ink">{formatMoney(target.amount, target.currency)}</span>
            </p>
            <TextField label="Причина" value={reason} onChange={(event) => setReason(event.target.value)} autoFocus />
            {liquidateError ? (
              <p className="border border-bad bg-bad-bg px-2 py-1.5 text-[13px] text-bad-ink" style={{ borderRadius: "var(--r-ctl)" }} role="alert">
                {liquidateError}
              </p>
            ) : null}
          </form>
        ) : null}
      </Modal>

      <Modal
        open={payOpen}
        title="Принять оплату"
        onClose={closePay}
        footer={
          <>
            <Button onClick={closePay} disabled={paySaving}>
              Отмена
            </Button>
            <Button variant="primary" type="submit" form="income-payment-form" disabled={!payEntry || paySaving}>
              {paySaving ? "Провожу…" : "Принять оплату"}
            </Button>
          </>
        }
      >
        <form
          id="income-payment-form"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submitPay();
          }}
        >
          <SelectField label="Договор" className="sm:col-span-2" value={payContractId} onChange={(event) => selectContract(event.currentTarget.value)}>
            {openContracts.length ? null : <option value="">Нет договоров с остатком</option>}
            {openContracts.map((entry) => (
              <option key={entry.contract.id} value={entry.contract.id}>
                {entry.contract.number} · {entry.client?.fullName ?? "клиент"} · остаток {formatMoney(entry.facts.remaining, entry.contract.currency)}
              </option>
            ))}
          </SelectField>
          <TextField label="Дата" type="date" value={payDate} onChange={(event) => setPayDate(event.currentTarget.value)} />
          <NumberField label="Сумма" value={payAmount} onChange={(event) => setPayAmount(event.currentTarget.value)} autoFocus />
          <SelectField
            label="Тип оплаты"
            value={payType}
            onChange={(event) => {
              const value = event.currentTarget.value;
              if (PAYMENT_LABEL[value as PaymentType]) setPayType(value as PaymentType);
            }}
          >
            <option value="installment">Очередной взнос</option>
            <option value="full">Полная оплата</option>
            <option value="reserve">Бронь</option>
          </SelectField>
          <TextField label="Назначение" value={payPurpose} onChange={(event) => setPayPurpose(event.currentTarget.value)} />
          <p className="text-[12px] leading-5 text-secondary sm:col-span-2">
            Платёж зачисляется в договор и проводится приходным кассовым ордером на счёт в валюте договора.
          </p>
          {payError ? (
            <p className="border border-bad bg-bad-bg px-2 py-1.5 text-[13px] text-bad-ink sm:col-span-2" style={{ borderRadius: "var(--r-ctl)" }} role="alert">
              {payError}
            </p>
          ) : null}
        </form>
      </Modal>
    </div>
  );
}

function buildJournal(state: DemoState): IncomeRow[] {
  return [...state.payments]
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.id.localeCompare(a.id))
    .map((payment, index) => {
      const unit = unitById(state, payment.unitId);
      const block = blockById(state, unit?.blockId);
      const project = projectById(state, unit?.projectId);
      const client = clientById(state, payment.clientId);
      return {
        id: payment.id,
        n: index + 1,
        paidAt: payment.paidAt,
        projectName: project?.name ?? "",
        blockName: block?.name ?? "",
        unitNumber: unit?.unitNumber ?? "",
        clientName: client?.fullName ?? "",
        paymentType: payment.paymentType,
        currency: payment.currency,
        amount: payment.amount,
        exchangeRate: payment.exchangeRate,
        amountUsd: payment.amountUsd,
        amountTjs: payment.amountTjs,
        purpose: payment.purpose,
        status: payment.status,
        reason: payment.liquidationReason,
      };
    });
}
