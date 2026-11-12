"use client";

import { useState, type FormEvent } from "react";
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
import { ActionMenu, Badge, Button, DataTable, KpiGrid, Modal, NumberField, PageHeader, SelectField, Tabs, TextField, type DataColumn, type MenuItem } from "@wedom/ui";
import { apiDelete, apiPatch, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
import { useJumpApply } from "@/lib/find-param";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { useCan } from "@/lib/permissions";
import { formatStatAmount, formatStatInt, usePublishHeaderStats } from "@/lib/header-stats";
import { run } from "@/lib/action-feedback";
import { escapeHtml, openPrint } from "@/features/print/open-print";
import { parseAmount } from "./convert";
import { downloadCsv } from "./csv";
import { Area, Money, PhoneLinks } from "./display";
import { dash, periodLabel } from "./labels";
import { ownerName, ownerOfUnit, unitCaption, unitCaptionShort } from "./lookup";

interface HousingUnitRow {
  id: string;
  title: string;
  short: string;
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
  const live = useDataMode() === "live";
  const summary = housingSummary(state);
  // House-maintenance spending is recognised by the category name, so a tenant without that article must not read 0 as "nothing was spent".
  const houseTracked = state.categories.some((category) => category.name.trim().toLocaleLowerCase("ru") === "обслуживание дома");
  const [tab, setTab] = useState<"charges" | "list" | "requests">("charges");
  // Заявки — отдельная вкладка и своя таблица: палитра несёт термин именно туда, а не в начисления.
  const [requestsQuery, setRequestsQuery] = useState("");
  // Переход из палитры раскрывает заявку сразу — но только роли, которой можно её править, потому что карточка
  // заявки и есть окно правки.
  useJumpApply((jump) => {
    if (!jump.find && !jump.cardId) return;
    setTab("requests");
    if (jump.find) setRequestsQuery(jump.find);
    if (!jump.cardId || !can.edit) return;
    const row = state.housingRequests.find((item) => item.id === jump.cardId);
    // Именно openEditRequest, а не setEditRequest: форма заявки заполняется из строки, и в одиночку
    // setEditRequest открыл бы пустое окно с потерянными телефоном и текстом.
    if (row) openEditRequest(row);
  });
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
  const [editCharge, setEditCharge] = useState<HousingCharge | null>(null);
  const [chargeTariff, setChargeTariff] = useState("");
  const [chargeError, setChargeError] = useState("");
  const [chargeSaving, setChargeSaving] = useState(false);
  const [deleteCharge, setDeleteCharge] = useState<HousingCharge | null>(null);
  const [chargeDeleting, setChargeDeleting] = useState(false);
  const [editRequest, setEditRequest] = useState<HousingRequest | null>(null);
  const [requestUnitId, setRequestUnitId] = useState("");
  const [requestPhone, setRequestPhone] = useState("");
  const [requestText, setRequestText] = useState("");
  const [requestEditError, setRequestEditError] = useState("");
  const [requestSaving, setRequestSaving] = useState(false);
  const [deleteRequest, setDeleteRequest] = useState<HousingRequest | null>(null);
  const [requestDeleting, setRequestDeleting] = useState(false);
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
      short: unitCaptionShort(state, unit.id),
      owner: ownerName(state, unit.id),
      area: unit.areaSqm,
      charged,
      paid,
      debt: sub2(charged, paid),
      charges,
    };
  });
  const periods = [...new Set(state.housingCharges.map((row) => row.period))].sort();
  const flatCharges = [...state.housingCharges].sort(
    (a, b) => b.period.localeCompare(a.period) || unitCaption(state, a.unitId).localeCompare(unitCaption(state, b.unitId), "ru"),
  );
  const requests = [...state.housingRequests].sort((a, b) => b.at.localeCompare(a.at));

  // The header answers "what does the house owe us in total", so it uses every period: the period picker
  // belongs to the accrual form and must not silently narrow the numbers shown next to the table footer.
  usePublishHeaderStats(
    [
      { label: "Лицевых счетов", value: formatStatInt(rows.length) },
      { label: "Начислено", value: formatStatAmount(summary.charged), tone: "info" },
      { label: "Оплачено", value: formatStatAmount(summary.collected), tone: "success" },
      { label: "Долг жильцов", value: formatStatAmount(summary.debt), tone: summary.debt > 0 ? "danger" : "default" },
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

  function openEditCharge(charge: HousingCharge) {
    setEditCharge(charge);
    setChargeTariff(String(charge.tariffPerSqm));
    setChargeError("");
  }

  async function submitChargeEdit(event: FormEvent) {
    event.preventDefault();
    if (!editCharge || chargeSaving) return;
    const value = parseAmount(chargeTariff);
    if (!(value > 0)) {
      setChargeError("Укажите тариф больше нуля");
      return;
    }
    setChargeSaving(true);
    setChargeError("");
    try {
      await apiPatch(`/housing/charges/${encodeURIComponent(editCharge.id)}`, { tariff: value });
      await refreshDomains(["housing"]);
      setEditCharge(null);
    } catch (reason) {
      setChargeError(reasonOf(reason));
    } finally {
      setChargeSaving(false);
    }
  }

  async function removeCharge() {
    if (!deleteCharge || chargeDeleting) return;
    setChargeDeleting(true);
    setChargeError("");
    try {
      await apiDelete(`/housing/charges/${encodeURIComponent(deleteCharge.id)}`);
      await refreshDomains(["housing"]);
      setDeleteCharge(null);
    } catch (reason) {
      setChargeError(reasonOf(reason));
    } finally {
      setChargeDeleting(false);
    }
  }

  function openEditRequest(row: HousingRequest) {
    setEditRequest(row);
    setRequestUnitId(row.unitId);
    setRequestPhone(row.phone);
    setRequestText(row.text);
    setRequestEditError("");
  }

  async function submitRequestEdit(event: FormEvent) {
    event.preventDefault();
    if (!editRequest || requestSaving) return;
    if (!requestUnitId || !requestText.trim() || !requestPhone.trim()) {
      setRequestEditError("Укажите квартиру, телефон и текст заявки");
      return;
    }
    setRequestSaving(true);
    setRequestEditError("");
    try {
      await apiPatch(`/housing/requests/${encodeURIComponent(editRequest.id)}`, {
        unitId: requestUnitId,
        phone: requestPhone.trim(),
        text: requestText.trim(),
      });
      await refreshDomains(["housing"]);
      setEditRequest(null);
    } catch (reason) {
      setRequestEditError(reasonOf(reason));
    } finally {
      setRequestSaving(false);
    }
  }

  async function removeRequest() {
    if (!deleteRequest || requestDeleting) return;
    setRequestDeleting(true);
    setRequestEditError("");
    try {
      await apiDelete(`/housing/requests/${encodeURIComponent(deleteRequest.id)}`);
      await refreshDomains(["housing"]);
      setDeleteRequest(null);
    } catch (reason) {
      setRequestEditError(reasonOf(reason));
    } finally {
      setRequestDeleting(false);
    }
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
    // Подъезд и этаж в строке лишние: список идёт по подъездам и этажам; полная подпись — в подсказке и в выгрузке.
    { id: "unit", header: "Квартира", sortValue: (row) => row.title, exportValue: (row) => row.title, cell: (row) => <span className="whitespace-nowrap" title={row.title}>{row.short}</span> },
    { id: "owner", header: "Собственник", card: "value", sortValue: (row) => row.owner, cell: (row) => <span className="whitespace-nowrap">{dash(row.owner)}</span> },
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
      card: "value",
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
      card: "value",
      numeric: true,
      sortValue: (row) => row.debt,
      footer: (items) => formatMoney(sum2(items.map((row) => row.debt)), "TJS"),
      cell: (row) => <Money value={row.debt} currency="TJS" />,
    },
    // На виду последние три месяца, остальные включаются в «Колонках».
    ...periods.map((item, index): DataColumn<HousingUnitRow> => ({
      id: item,
      hideByDefault: index < periods.length - 3,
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

  const requestActionColumn: DataColumn<HousingRequest> = {
    id: "actions",
    header: "Действия",
    width: "90px",
    card: "actions",
    // «Закрыть заявку» жила кнопкой в колонке статуса и растягивала её до 213 px: теперь пункт меню вместе с правкой.
    cell: (row) => {
      if (!can.edit) return "—";
      const items: MenuItem[] = [];
      if (row.status === "open") items.push({ label: "Закрыть заявку", onSelect: () => void run(actions.closeHousingRequest(row.id)) });
      if (live) {
        items.push({ label: "Изменить", onSelect: () => openEditRequest(row) });
        items.push({
          label: "Удалить",
          tone: "danger",
          onSelect: () => {
            setRequestEditError("");
            setDeleteRequest(row);
          },
        });
      }
      return items.length ? <ActionMenu className="h-11 px-2 text-[12px] md:h-7" items={items} /> : "—";
    },
  };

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
      exportValue: (row) => unitCaption(state, row.unitId),
      cell: (row) => <span className="whitespace-nowrap" title={unitCaption(state, row.unitId)}>{unitCaptionShort(state, row.unitId)}</span>,
    },
    { id: "author", header: "Автор", sortValue: (row) => row.author, cell: (row) => row.author },
    { id: "phone", header: "Телефон", width: "170px", sortValue: (row) => row.phone, cell: (row) => <PhoneLinks phone={row.phone} /> },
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
      sortValue: (row) => row.status,
      cell: (row) => (row.status === "open" ? <Badge tone="neutral">Открыта</Badge> : <Badge tone="sold">Закрыта</Badge>),
    },
    requestActionColumn,
  ];

  const chargeListColumns: DataColumn<HousingCharge>[] = [
    {
      id: "period",
      header: "Период",
      width: "110px",
      sortValue: (row) => row.period,
      cell: (row) => periodLabel(row.period),
    },
    {
      id: "unit",
      header: "Квартира",
      sortValue: (row) => unitCaption(state, row.unitId),
      cell: (row) => <span className="whitespace-nowrap">{unitCaption(state, row.unitId)}</span>,
    },
    {
      id: "area",
      header: "Площадь",
      numeric: true,
      width: "110px",
      sortValue: (row) => row.areaSqm,
      cell: (row) => <Area value={row.areaSqm} />,
    },
    {
      id: "tariff",
      header: "Тариф",
      numeric: true,
      sortValue: (row) => row.tariffPerSqm,
      cell: (row) => <Money value={row.tariffPerSqm} currency="TJS" />,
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
      sortValue: (row) => sub2(row.charged, row.paid),
      footer: (items) => formatMoney(sum2(items.map((row) => sub2(row.charged, row.paid))), "TJS"),
      cell: (row) => <Money value={sub2(row.charged, row.paid)} currency="TJS" />,
    },
    {
      id: "actions",
      header: "Действия",
      width: "90px",
      card: "actions",
      cell: (row) =>
        live && can.edit && row.paid <= 0 ? (
          <ActionMenu
            className="h-11 px-2 text-[12px] md:h-7"
            items={[
              { label: "Изменить", onSelect: () => openEditCharge(row) },
              {
                label: "Удалить",
                tone: "danger",
                onSelect: () => {
                  setChargeError("");
                  setDeleteCharge(row);
                },
              },
            ]}
          />
        ) : (
          <span title={row.paid > 0 ? "Сначала ликвидируйте кассовый ордер оплаты" : undefined}>—</span>
        ),
    },
  ];

  function exportChargeList() {
    downloadCsv("начисления-квартплаты.csv", [
      ["Период", "Квартира", "Площадь", "Тариф", "Начислено", "Оплачено", "Долг"],
      ...flatCharges.map((row) => [
        periodLabel(row.period),
        unitCaption(state, row.unitId),
        formatArea(row.areaSqm),
        formatMoney(row.tariffPerSqm, "TJS"),
        formatMoney(row.charged, "TJS"),
        formatMoney(row.paid, "TJS"),
        formatMoney(sub2(row.charged, row.paid), "TJS"),
      ]),
    ]);
  }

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
        actions={
          tab === "charges" ? (
            can.create ? (
              <Button variant="primary" onClick={openAccrue}>
                Начислить
              </Button>
            ) : null
          ) : tab === "requests" && can.create ? (
            <Button variant="primary" onClick={openRequest}>
              Новая заявка
            </Button>
          ) : null
        }
      />
      <KpiGrid
        items={[
          { label: "Начислено", value: formatMoney(summary.charged, "TJS") },
          { label: "Собрано", value: formatMoney(summary.collected, "TJS") },
          { label: "Потрачено", value: formatMoney(summary.spent, "TJS"), hint: houseTracked ? undefined : "статья «Обслуживание дома» не заведена" },
        ]}
      />
      <Tabs
        variant="segmented"
        label="Вид квартплаты"
        tabs={[
          { id: "charges", label: "Квартиры и оплаты" },
          ...(live ? [{ id: "list", label: "Начисления", count: flatCharges.length }] : []),
          { id: "requests", label: "Заявки жильцов" },
        ]}
        value={tab}
        onChange={(id) => setTab(id === "requests" ? "requests" : id === "list" ? "list" : "charges")}
      />
      {tab === "charges" ? (
        <DataTable
          moreItems={
            can.export
              ? [
                  { label: receipt ? `Печать квитанции · ${unitCaption(state, receipt.unitId)}, ${periodLabel(receipt.period)}` : "Печать квитанции (выберите ячейку)", onSelect: () => receipt && printReceipt(receipt), disabled: !receipt },
                  { label: "Скачать CSV", onSelect: exportCharges },
                ]
              : undefined
          }
          rows={rows}
          columns={chargeColumns}
          getRowId={(row) => row.id}
          empty="Нет начислений по сданным квартирам"
        />
      ) : tab === "list" ? (
        <DataTable moreItems={can.export ? [{ label: "Скачать CSV", onSelect: exportChargeList }] : undefined} rows={flatCharges} columns={chargeListColumns} getRowId={(row) => row.id} empty="Нет начислений" />
      ) : (
        <DataTable moreItems={can.export ? [{ label: "Скачать CSV", onSelect: exportRequests }] : undefined} initialQuery={requestsQuery} rows={requests} columns={requestColumns} getRowId={(row) => row.id} empty="Нет заявок" />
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

      <Modal
        open={Boolean(editCharge)}
        title={editCharge ? `Изменить начисление · ${periodLabel(editCharge.period)}` : "Изменить начисление"}
        onClose={() => {
          if (chargeSaving) return;
          setEditCharge(null);
          setChargeError("");
        }}
        footer={
          <>
            <Button disabled={chargeSaving} onClick={() => setEditCharge(null)}>
              Отмена
            </Button>
            <Button variant="primary" type="submit" form="housing-charge-edit" disabled={chargeSaving}>
              {chargeSaving ? "Сохраняю…" : "Сохранить"}
            </Button>
          </>
        }
      >
        {editCharge ? (
          <form id="housing-charge-edit" className="flex flex-col gap-3" onSubmit={submitChargeEdit}>
            <p className="text-[13px] text-secondary">
              {unitCaption(state, editCharge.unitId)} · площадь <span className="num">{formatArea(editCharge.areaSqm)}</span>
            </p>
            <NumberField label="Тариф, с. за м²" value={chargeTariff} onChange={(event) => setChargeTariff(event.currentTarget.value)} autoFocus />
            <p className="text-[12px] leading-5 text-secondary">Начисленная сумма пересчитывается по площади квартиры. Оплаченное начисление изменить нельзя.</p>
            {chargeError ? <p className="text-[12px] text-bad-ink" role="alert">{chargeError}</p> : null}
          </form>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleteCharge)}
        title="Удалить начисление"
        onClose={() => {
          if (chargeDeleting) return;
          setDeleteCharge(null);
          setChargeError("");
        }}
        footer={
          <>
            <Button disabled={chargeDeleting} onClick={() => setDeleteCharge(null)}>
              Отмена
            </Button>
            <Button variant="danger" disabled={chargeDeleting} onClick={() => void removeCharge()}>
              {chargeDeleting ? "Удаляю…" : "Удалить безвозвратно"}
            </Button>
          </>
        }
      >
        {deleteCharge ? (
          <div className="grid gap-3">
            <p className="text-[13px] text-ink">
              {unitCaption(state, deleteCharge.unitId)} · {periodLabel(deleteCharge.period)}
            </p>
            <p className="text-[12px] leading-5 text-secondary">
              Начисление без оплат будет удалено. Если по нему уже поступали деньги, сначала ликвидируйте кассовый ордер.
            </p>
            {chargeError ? <p className="text-[12px] text-bad-ink" role="alert">{chargeError}</p> : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(editRequest)}
        title="Изменить заявку"
        onClose={() => {
          if (requestSaving) return;
          setEditRequest(null);
          setRequestEditError("");
        }}
        footer={
          <>
            <Button disabled={requestSaving} onClick={() => setEditRequest(null)}>
              Отмена
            </Button>
            <Button variant="primary" type="submit" form="housing-request-edit" disabled={requestSaving}>
              {requestSaving ? "Сохраняю…" : "Сохранить"}
            </Button>
          </>
        }
      >
        {editRequest ? (
          <form id="housing-request-edit" className="flex flex-col gap-3" onSubmit={submitRequestEdit}>
            <SelectField label="Квартира" value={requestUnitId} onChange={(event) => setRequestUnitId(event.currentTarget.value)}>
              <option value="">Выберите квартиру</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unitCaption(state, unit.id)}
                </option>
              ))}
            </SelectField>
            <TextField label="Телефон" value={requestPhone} onChange={(event) => setRequestPhone(event.currentTarget.value)} />
            <TextField label="Текст" value={requestText} onChange={(event) => setRequestText(event.currentTarget.value)} />
            {requestEditError ? <p className="text-[12px] text-bad-ink" role="alert">{requestEditError}</p> : null}
          </form>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleteRequest)}
        title="Удалить заявку"
        onClose={() => {
          if (requestDeleting) return;
          setDeleteRequest(null);
          setRequestEditError("");
        }}
        footer={
          <>
            <Button disabled={requestDeleting} onClick={() => setDeleteRequest(null)}>
              Отмена
            </Button>
            <Button variant="danger" disabled={requestDeleting} onClick={() => void removeRequest()}>
              {requestDeleting ? "Удаляю…" : "Удалить безвозвратно"}
            </Button>
          </>
        }
      >
        {deleteRequest ? (
          <div className="grid gap-3">
            <p className="text-[13px] text-ink">
              {unitCaption(state, deleteRequest.unitId)} · {deleteRequest.author}
            </p>
            <p className="max-h-32 overflow-y-auto text-[13px] text-secondary">{deleteRequest.text}</p>
            <p className="text-[12px] leading-5 text-secondary">Заявка будет удалена без возможности восстановления.</p>
            {requestEditError ? <p className="text-[12px] text-bad-ink" role="alert">{requestEditError}</p> : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
