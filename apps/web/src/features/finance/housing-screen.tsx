"use client";

import { useState } from "react";
import {
  formatArea,
  formatDateTime,
  formatMoney,
  housingSummary,
  sub2,
  sum2,
  type HousingCharge,
  type HousingRequest,
} from "@wedom/shared";
import { Badge, Button, DataTable, KpiGrid, Modal, NumberField, PageHeader, SelectField, Tabs, TextField, type DataColumn } from "@wedom/ui";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { useCan } from "@/lib/permissions";
import { formatStatAmount, formatStatInt, usePublishHeaderStats } from "@/lib/header-stats";
import { run } from "@/lib/action-feedback";
import { escapeHtml, openPrint } from "@/features/print/open-print";
import { parseAmount } from "./convert";
import { downloadCsv } from "./csv";
import { Area, Money, PhoneLinks } from "./display";
import { dash, periodLabel } from "./labels";
import { ownerName, ownerOfUnit, unitCaption } from "./lookup";

interface HousingUnitRow {
  id: string;
  title: string;
  owner: string;
  area: number;
  charged: number;
  paid: number;
  debt: number;
  charges: HousingCharge[];
}

export function HousingScreen() {
  const state = useDemo();
  const actions = useDemoActions();
  const summary = housingSummary(state);
  const [tab, setTab] = useState<"charges" | "requests">("charges");
  const [payId, setPayId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payAccountId, setPayAccountId] = useState("");
  const [payError, setPayError] = useState("");
  const [accrueOpen, setAccrueOpen] = useState(false);
  const [period, setPeriod] = useState(state.today.slice(0, 7));
  const [tariff, setTariff] = useState("");
  const [accrueError, setAccrueError] = useState("");
  const [requestOpen, setRequestOpen] = useState(false);
  const [unitId, setUnitId] = useState("");
  const [phone, setPhone] = useState("");
  const [text, setText] = useState("");
  const [requestError, setRequestError] = useState("");
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const can = useCan("housing");

  const commissioned = new Set(state.blocks.filter((block) => block.constructionStatus === "commissioned").map((block) => block.id));
  const chargesByUnit = new Map<string, HousingCharge[]>();
  for (const charge of state.housingCharges) {
    const list = chargesByUnit.get(charge.unitId) ?? [];
    list.push(charge);
    chargesByUnit.set(charge.unitId, list);
  }
  const units = state.units
    .filter((unit) => (commissioned.has(unit.blockId) && unit.category !== "parking") || chargesByUnit.has(unit.id))
    .sort((a, b) => a.entrance - b.entrance || a.floor - b.floor || a.unitNumber.localeCompare(b.unitNumber, "ru", { numeric: true }));
  const rows: HousingUnitRow[] = units.map((unit) => {
    const charges = chargesByUnit.get(unit.id) ?? [];
    const charged = sum2(charges.map((row) => row.charged));
    const paid = sum2(charges.map((row) => row.paid));
    return {
      id: unit.id,
      title: unitCaption(state, unit.id),
      owner: ownerName(state, unit.id),
      area: unit.areaSqm,
      charged,
      paid,
      debt: sub2(charged, paid),
      charges,
    };
  });
  const periods = [...new Set(state.housingCharges.map((row) => row.period))].sort();
  const requests = [...state.housingRequests].sort((a, b) => b.at.localeCompare(a.at));

  const periodCharges = state.housingCharges.filter((row) => row.period === period);
  const chargedTotal = sum2(periodCharges.map((row) => row.charged));
  const paidTotal = sum2(periodCharges.map((row) => row.paid));
  const debtTotal = sub2(chargedTotal, paidTotal);

  usePublishHeaderStats(
    [
      { label: "Лицевых счетов", value: formatStatInt(rows.length) },
      { label: "Начислено", value: formatStatAmount(chargedTotal), tone: "info" },
      { label: "Оплачено", value: formatStatAmount(paidTotal), tone: "success" },
      { label: "Долг жильцов", value: formatStatAmount(debtTotal), tone: debtTotal > 0 ? "danger" : "default" },
    ],
    "housing",
  );
  const paying = state.housingCharges.find((row) => row.id === payId);
  const payingDebt = paying ? sub2(paying.charged, paying.paid) : 0;
  const payAccounts = state.accounts.filter((account) => account.currency === "TJS");
  const defaultPayAccount = payAccounts.find((account) => account.type === "cash") ?? payAccounts[0];
  const receipt = state.housingCharges.find((row) => row.id === receiptId) ?? null;

  function openPay(charge: HousingCharge) {
    setPayId(charge.id);
    setReceiptId(charge.id);
    setPayAmount(String(sub2(charge.charged, charge.paid)));
    setPayAccountId(defaultPayAccount?.id ?? "");
    setPayError("");
  }

  function printReceipt(charge: HousingCharge) {
    const debt = sub2(charge.charged, charge.paid);
    openPrint(
      `Квитанция ${periodLabel(charge.period)}`,
      `<h1>Квитанция</h1>
<table><tbody>
<tr><th>Квартира</th><td>${escapeHtml(unitCaption(state, charge.unitId))}</td></tr>
<tr><th>Собственник</th><td>${escapeHtml(ownerName(state, charge.unitId))}</td></tr>
<tr><th>Период</th><td>${escapeHtml(periodLabel(charge.period))}</td></tr>
<tr><th>Площадь</th><td class="num">${escapeHtml(formatArea(charge.areaSqm))}</td></tr>
<tr><th>Тариф</th><td class="num">${escapeHtml(formatMoney(charge.tariffPerSqm, "TJS"))}</td></tr>
<tr><th>Начислено</th><td class="num right">${escapeHtml(formatMoney(charge.charged, "TJS"))}</td></tr>
<tr><th>Оплачено</th><td class="num right">${escapeHtml(formatMoney(charge.paid, "TJS"))}</td></tr>
<tr><th>Долг</th><td class="num right">${escapeHtml(formatMoney(debt, "TJS"))}</td></tr>
</tbody></table>`,
      { kind: "receipt", id: charge.id },
    );
  }

  async function submitPay() {
    if (!paying || saving) return;
    const amount = parseAmount(payAmount);
    const payable = amount > payingDebt ? payingDebt : amount;
    if (!(payable > 0)) {
      setPayError("Укажите сумму больше нуля");
      return;
    }
    if (!payAccountId) {
      setPayError("Выберите счёт зачисления");
      return;
    }
    setSaving(true);
    const result = await actions.payHousing(paying.id, payable, payAccountId);
    setSaving(false);
    if (!result.ok) {
      setPayError(result.reason);
      return;
    }
    setPayId(null);
  }

  function openAccrue() {
    const latest = [...state.housingCharges].sort((a, b) => b.period.localeCompare(a.period))[0];
    setPeriod(state.today.slice(0, 7));
    setTariff(latest ? String(latest.tariffPerSqm) : "");
    setAccrueError("");
    setAccrueOpen(true);
  }

  async function submitAccrue() {
    if (saving) return;
    const value = parseAmount(tariff);
    if (!/^\d{4}-\d{2}$/.test(period)) {
      setAccrueError("Укажите период");
      return;
    }
    if (!(value > 0)) {
      setAccrueError("Укажите тариф больше нуля");
      return;
    }
    setSaving(true);
    const result = await actions.accrueHousing(period, value);
    setSaving(false);
    if (!result.ok) {
      setAccrueError(result.reason);
      return;
    }
    setAccrueOpen(false);
  }

  function openRequest() {
    const first = units[0];
    setUnitId(first?.id ?? "");
    setPhone(first ? (ownerOfUnit(state, first.id)?.phone ?? "") : "");
    setText("");
    setRequestError("");
    setRequestOpen(true);
  }

  async function submitRequest() {
    if (saving) return;
    if (!unitId) {
      setRequestError("Выберите квартиру");
      return;
    }
    if (!text.trim()) {
      setRequestError("Опишите заявку");
      return;
    }
    if (!phone.trim()) {
      setRequestError("Укажите телефон");
      return;
    }
    setSaving(true);
    const result = await actions.addHousingRequest({ unitId, text: text.trim(), phone: phone.trim() });
    setSaving(false);
    if (!result.ok) {
      setRequestError(result.reason);
      return;
    }
    setRequestOpen(false);
  }

  const chargeColumns: DataColumn<HousingUnitRow>[] = [
    { id: "unit", header: "Квартира", width: "280px", sortValue: (row) => row.title, cell: (row) => <span className="whitespace-nowrap">{row.title}</span> },
    { id: "owner", header: "Собственник", sortValue: (row) => row.owner, cell: (row) => <span className="whitespace-nowrap">{dash(row.owner)}</span> },
    {
      id: "area",
      header: "Площадь",
      numeric: true,
      width: "110px",
      sortValue: (row) => row.area,
      cell: (row) => <Area value={row.area} />,
    },
    {
      id: "charged",
      header: "Начислено",
      numeric: true,
      sortValue: (row) => row.charged,
      footer: (items) => formatMoney(sum2(items.map((row) => row.charged)), "TJS"),
      cell: (row) => <Money value={row.charged} currency="TJS" />,
    },
    {
      id: "paid",
      header: "Оплачено",
      numeric: true,
      sortValue: (row) => row.paid,
      footer: (items) => formatMoney(sum2(items.map((row) => row.paid)), "TJS"),
      cell: (row) => <Money value={row.paid} currency="TJS" />,
    },
    {
      id: "debt",
      header: "Долг",
      numeric: true,
      sortValue: (row) => row.debt,
      footer: (items) => formatMoney(sum2(items.map((row) => row.debt)), "TJS"),
      cell: (row) => <Money value={row.debt} currency="TJS" />,
    },
    ...periods.map((item): DataColumn<HousingUnitRow> => ({
      id: item,
      header: periodLabel(item),
      numeric: true,
      width: "120px",
      sortValue: (row) => row.charges.find((charge) => charge.period === item)?.paid ?? -1,
      footer: (items) => formatMoney(sum2(items.flatMap((row) => row.charges.filter((charge) => charge.period === item).map((charge) => charge.paid))), "TJS"),
      cell: (row) => {
        const charge = row.charges.find((entry) => entry.period === item);
        if (!charge) return "—";
        const debt = sub2(charge.charged, charge.paid);
        const picked = charge.id === receiptId;
        if (debt <= 0) {
          if (!can.export) return <span className="h-7 whitespace-nowrap px-1"><Money value={charge.paid} currency="TJS" /></span>;
          return (
            <Button
              variant="ghost"
              className={`h-7 whitespace-nowrap px-1${picked ? " font-medium" : ""}`}
              title="Выбрать квитанцию"
              aria-pressed={picked}
              onClick={() => setReceiptId(charge.id)}
            >
              <Money value={charge.paid} currency="TJS" />
            </Button>
          );
        }
        if (!can.edit) return <span className="h-7 whitespace-nowrap px-1"><Money value={charge.paid} currency="TJS" /></span>;
        return (
          <Button
            variant="ghost"
            className={`h-7 whitespace-nowrap px-1${picked ? " font-medium" : ""}`}
            title={`Начислено ${formatMoney(charge.charged, "TJS")}, долг ${formatMoney(debt, "TJS")}`}
            aria-label={`Оплатить ${periodLabel(item)}, долг ${formatMoney(debt, "TJS")}`}
            aria-pressed={picked}
            onClick={() => openPay(charge)}
          >
            <Money value={charge.paid} currency="TJS" />
          </Button>
        );
      },
    })),
  ];

  const requestColumns: DataColumn<HousingRequest>[] = [
    {
      id: "date",
      header: "Дата",
      width: "140px",
      sortValue: (row) => row.at,
      cell: (row) => <span className="num whitespace-nowrap">{formatDateTime(row.at)}</span>,
    },
    {
      id: "unit",
      header: "Квартира",
      sortValue: (row) => unitCaption(state, row.unitId),
      cell: (row) => unitCaption(state, row.unitId),
    },
    { id: "author", header: "Автор", sortValue: (row) => row.author, cell: (row) => row.author },
    { id: "phone", header: "Телефон", width: "240px", sortValue: (row) => row.phone, cell: (row) => <PhoneLinks phone={row.phone} /> },
    {
      id: "text",
      header: "Текст",
      sortValue: (row) => row.text,
      cell: (row) => (
        <span className="block max-w-[360px] truncate" title={row.text}>
          {row.text}
        </span>
      ),
    },
    {
      id: "status",
      header: "Статус",
      width: "220px",
      sortValue: (row) => row.status,
      cell: (row) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          {row.status === "open" ? <Badge tone="neutral">Открыта</Badge> : <Badge tone="sold">Закрыта</Badge>}
          {row.status === "open" && can.edit ? (
            <Button className="h-7 px-2" onClick={() => void run(actions.closeHousingRequest(row.id))}>
              Закрыть заявку
            </Button>
          ) : null}
        </span>
      ),
    },
  ];

  function exportCharges() {
    downloadCsv("квартплата.csv", [
      ["Квартира", "Собственник", "Площадь", "Начислено", "Оплачено", "Долг", ...periods.map(periodLabel)],
      ...rows.map((row) => [
        row.title,
        row.owner,
        formatArea(row.area),
        formatMoney(row.charged, "TJS"),
        formatMoney(row.paid, "TJS"),
        formatMoney(row.debt, "TJS"),
        ...periods.map((item) => {
          const charge = row.charges.find((entry) => entry.period === item);
          return charge ? formatMoney(charge.paid, "TJS") : "";
        }),
      ]),
    ]);
  }

  function exportRequests() {
    downloadCsv("заявки-жильцов.csv", [
      ["Дата", "Квартира", "Автор", "Телефон", "Текст", "Статус"],
      ...requests.map((row) => [
        formatDateTime(row.at),
        unitCaption(state, row.unitId),
        row.author,
        row.phone,
        row.text,
        row.status === "open" ? "Открыта" : "Закрыта",
      ]),
    ]);
  }

  return (
    <>
      <PageHeader
        title="Квартплата"
        description="Начисления по сданным квартирам. В ячейке месяца — оплаченная сумма. Если по периоду есть долг, нажмите на неё и проведите оплату."
        actions={
          tab === "charges" ? (
            <>
              {receipt ? (
                <span className="max-w-[240px] truncate text-[12px] text-secondary">
                  {unitCaption(state, receipt.unitId)} · {periodLabel(receipt.period)}
                </span>
              ) : null}
              {can.export ? (
                <>
                  <Button variant="secondary" disabled={!receipt} onClick={() => receipt && printReceipt(receipt)}>
                    Печать
                  </Button>
                  <Button onClick={exportCharges}>CSV</Button>
                </>
              ) : null}
              {can.create ? (
                <Button variant="primary" onClick={openAccrue}>
                  Начислить
                </Button>
              ) : null}
            </>
          ) : (
            <>
              {can.export ? <Button onClick={exportRequests}>CSV</Button> : null}
              {can.create ? (
                <Button variant="primary" onClick={openRequest}>
                  Новая заявка
                </Button>
              ) : null}
            </>
          )
        }
      />
      <KpiGrid
        items={[
          { label: "Начислено", value: formatMoney(summary.charged, "TJS") },
          { label: "Собрано", value: formatMoney(summary.collected, "TJS") },
          { label: "Потрачено", value: formatMoney(summary.spent, "TJS") },
        ]}
      />
      <Tabs
        tabs={[
          { id: "charges", label: "Квартиры и оплаты" },
          { id: "requests", label: "Заявки жильцов" },
        ]}
        value={tab}
        onChange={(id) => setTab(id === "requests" ? "requests" : "charges")}
      />
      {tab === "charges" ? (
        <DataTable rows={rows} columns={chargeColumns} getRowId={(row) => row.id} empty="Нет начислений по сданным квартирам" />
      ) : (
        <DataTable rows={requests} columns={requestColumns} getRowId={(row) => row.id} empty="Нет заявок" />
      )}

      <Modal
        open={Boolean(paying)}
        title={paying ? `Оплата · ${periodLabel(paying.period)}` : "Оплата"}
        onClose={() => setPayId(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => paying && printReceipt(paying)}>
              Печать
            </Button>
            <Button onClick={() => setPayId(null)}>Отмена</Button>
            <Button variant="primary" type="submit" form="housing-pay" disabled={saving || !payAccountId}>
              {saving ? "Провожу…" : "Оплатить"}
            </Button>
          </>
        }
      >
        {paying ? (
          <form
            id="housing-pay"
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              submitPay();
            }}
          >
            <div className="text-[13px] text-secondary">
              <div className="text-ink">{unitCaption(state, paying.unitId)}</div>
              <div className="mt-2">
                Начислено <Money value={paying.charged} currency="TJS" />
              </div>
              <div>
                Оплачено <Money value={paying.paid} currency="TJS" />
              </div>
              <div>
                Долг <Money value={payingDebt} currency="TJS" />
              </div>
            </div>
            <NumberField label="Сумма, с." value={payAmount} onChange={(event) => setPayAmount(event.currentTarget.value)} autoFocus />
            <SelectField label="Счёт зачисления" value={payAccountId} onChange={(event) => setPayAccountId(event.currentTarget.value)}>
              {payAccounts.length === 0 ? <option value="">Нет счёта в TJS</option> : null}
              {payAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </SelectField>
            {payError ? <p className="text-[12px] text-bad-ink" role="alert">{payError}</p> : null}
          </form>
        ) : null}
      </Modal>

      <Modal
        open={accrueOpen}
        title="Начислить квартплату"
        onClose={() => setAccrueOpen(false)}
        footer={
          <>
            <Button onClick={() => setAccrueOpen(false)}>Отмена</Button>
            <Button variant="primary" type="submit" form="housing-accrue" disabled={saving}>
              {saving ? "Начисляю…" : "Начислить"}
            </Button>
          </>
        }
      >
        <form
          id="housing-accrue"
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            submitAccrue();
          }}
        >
          <TextField label="Период" type="month" value={period} onChange={(event) => setPeriod(event.currentTarget.value)} />
          <NumberField label="Тариф, с. за м²" value={tariff} onChange={(event) => setTariff(event.currentTarget.value)} />
          <p className="text-[12px] leading-4 text-secondary">Начисление идёт по сданным квартирам, кроме паркинга. Уже созданные строки этого периода пропускаются.</p>
          {accrueError ? <p className="text-[12px] text-bad-ink" role="alert">{accrueError}</p> : null}
        </form>
      </Modal>

      <Modal
        open={requestOpen}
        title="Новая заявка"
        onClose={() => setRequestOpen(false)}
        footer={
          <>
            <Button onClick={() => setRequestOpen(false)}>Отмена</Button>
            <Button variant="primary" type="submit" form="housing-request" disabled={saving}>
              {saving ? "Добавляю…" : "Добавить"}
            </Button>
          </>
        }
      >
        <form
          id="housing-request"
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            submitRequest();
          }}
        >
          <SelectField
            label="Квартира"
            value={unitId}
            onChange={(event) => {
              const next = event.currentTarget.value;
              setUnitId(next);
              setPhone(ownerOfUnit(state, next)?.phone ?? "");
            }}
          >
            <option value="">Выберите квартиру</option>
            {units.map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unitCaption(state, unit.id)}
              </option>
            ))}
          </SelectField>
          <TextField label="Телефон" value={phone} onChange={(event) => setPhone(event.currentTarget.value)} />
          <TextField label="Текст" value={text} onChange={(event) => setText(event.currentTarget.value)} />
          {requestError ? <p className="text-[12px] text-bad-ink" role="alert">{requestError}</p> : null}
        </form>
      </Modal>
    </>
  );
}
