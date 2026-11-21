"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  amountInWords,
  counterpartyById,
  formatDate,
  formatMoney,
  formatQty,
  formatRate,
  mul2,
  projectById,
  type Currency,
  type InvoiceSettlement,
} from "@wedom/shared";
import { ActionMenu, Badge, Button, DataTable, Filters, Modal, PeriodFilter, NumberField, PageHeader, Panel, SelectField, Tabs, TextArea, TextField, type DataColumn } from "@wedom/ui";
import { useCan } from "@/lib/permissions";
import { useFindTerm } from "@/lib/find-param";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { useReveal } from "@/lib/use-reveal";
import { escapeHtml, openPrint } from "@/features/print/open-print";

interface InvoiceLineDraft {
  key: string;
  material: string;
  unit: string;
  quantity: string;
  price: string;
}

interface InvoiceDraft {
  projectId: string;
  counterpartyId: string;
  supplierDoc: string;
  settlement: InvoiceSettlement;
  currency: Currency;
  accountId: string;
  date: string;
  note: string;
  lines: InvoiceLineDraft[];
}

function parseDecimal(value: string) {
  const parsed = Number(value.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

let invoiceLineKey = 0;

function blankLine(): InvoiceLineDraft {
  invoiceLineKey += 1;
  return { key: `ln-${invoiceLineKey}`, material: "", unit: "", quantity: "", price: "" };
}

function blankInvoice(today: string, projectId: string, counterpartyId: string): InvoiceDraft {
  return {
    projectId,
    counterpartyId,
    supplierDoc: "",
    settlement: "debt",
    currency: "USD",
    accountId: "",
    date: today,
    note: "",
    lines: [blankLine()],
  };
}

export default function InvoicesPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const can = useCan("invoices");
  const findTerm = useFindTerm();
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState("posted");
  // The screen opens on «Проведённые», but a found invoice can be a черновик or a ликвидированная — show all.
  useEffect(() => {
    if (findTerm) setTab("all");
  }, [findTerm]);
  const [range, setRange] = useState({ from: "", to: "" });
  const inRange = (row: { date: string }) => (!range.from || row.date >= range.from) && (!range.to || row.date <= range.to);
  const [draft, setDraft] = useState<InvoiceDraft>(() => blankInvoice(state.today, state.projects[0]?.id ?? "", state.counterparties[0]?.id ?? ""));
  const [formError, setFormError] = useState("");
  const [openedId, setOpenedId] = useState<string | null>(null);
  const detailRef = useReveal<HTMLDivElement>(openedId);
  const [liquidateId, setLiquidateId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [liquidating, setLiquidating] = useState(false);
  const [liquidateError, setLiquidateError] = useState("");
  const [metaId, setMetaId] = useState<string | null>(null);
  const [metaSupplierDoc, setMetaSupplierDoc] = useState("");
  const [metaNote, setMetaNote] = useState("");
  const [metaSaving, setMetaSaving] = useState(false);
  const [metaError, setMetaError] = useState("");

  const opened = state.invoices.find((row) => row.id === openedId) ?? null;
  const liquidateTarget = state.invoices.find((row) => row.id === liquidateId) ?? null;
  const metaTarget = state.invoices.find((row) => row.id === metaId) ?? null;

  const paidAccounts = state.accounts.filter((account) => account.currency === draft.currency);
  const paidAccountId = draft.accountId || (paidAccounts.find((account) => account.type === "cash") ?? paidAccounts[0])?.id || "";

  function patchDraft(partial: Partial<InvoiceDraft>) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  function patchLine(key: string, partial: Partial<InvoiceLineDraft>) {
    setDraft((current) => ({
      ...current,
      lines: current.lines.map((line) => (line.key === key ? { ...line, ...partial } : line)),
    }));
  }

  function addLine() {
    setDraft((current) => ({ ...current, lines: [...current.lines, blankLine()] }));
  }

  function removeLine(key: string) {
    setDraft((current) => ({
      ...current,
      lines: current.lines.length === 1 ? current.lines : current.lines.filter((line) => line.key !== key),
    }));
  }

  const columns: DataColumn<(typeof state.invoices)[number]>[] = [
    {
      id: "number",
      header: "N", hideByDefault: true,
      cell: (row) => (
        <div className="py-1 leading-4">
          <div>{row.number}</div>
          <div className="max-w-[240px] truncate text-[12px] text-secondary">
            {row.lines.map((line) => `${line.material} ${formatQty(line.quantity)} ${line.unit}`).join(" · ")}
          </div>
        </div>
      ),
      sortValue: (row) => row.number,
    },
    {
      id: "date",
      header: "Дата", card: "value",
      cell: (row) => <span className="num">{formatDate(row.date)}</span>,
      sortValue: (row) => row.date,
    },
    {
      id: "project",
      header: "ЖК", card: "sub",
      cell: (row) => projectById(state, row.projectId)?.name ?? "—",
      sortValue: (row) => projectById(state, row.projectId)?.name ?? "",
    },
    {
      id: "supplierDoc",
      header: "Входящий номер",
      cell: (row) => row.supplierDoc,
      sortValue: (row) => row.supplierDoc,
    },
    {
      id: "supplier",
      header: "Поставщик", pin: true, card: "title",
      cell: (row) => counterpartyById(state, row.counterpartyId)?.name ?? "—",
      sortValue: (row) => counterpartyById(state, row.counterpartyId)?.name ?? "",
    },
    {
      id: "settlement",
      header: "Расчёт", hideByDefault: true,
      cell: (row) => <Badge tone={row.settlement === "paid" ? "sold" : "reserved"}>{row.settlement === "paid" ? "оплачено" : "в долг"}</Badge>,
      sortValue: (row) => row.settlement,
    },
    {
      id: "currency",
      header: "Валюта", hideByDefault: true,
      cell: (row) => <span className="num">{row.currency}</span>,
      sortValue: (row) => row.currency,
      width: "72px",
    },
    {
      id: "amount",
      header: "Сумма", card: "value",
      numeric: true,
      cell: (row) => <span className="num whitespace-nowrap">{formatMoney(row.amount, row.currency)}</span>,
      sortValue: (row) => row.amount,
    },
    {
      id: "rate",
      header: "Курс", hideByDefault: true,
      numeric: true,
      cell: (row) => <span className="num">{formatRate(row.exchangeRate)}</span>,
      sortValue: (row) => row.exchangeRate,
    },
    {
      id: "usd",
      header: "USD",
      numeric: true,
      cell: (row) => <span className="num whitespace-nowrap">{formatMoney(row.amountUsd, "USD")}</span>,
      sortValue: (row) => row.amountUsd,
    },
    {
      id: "tjs",
      header: "TJS",
      numeric: true,
      cell: (row) => <span className="num whitespace-nowrap">{formatMoney(row.amountTjs, "TJS")}</span>,
      sortValue: (row) => row.amountTjs,
    },
    {
      id: "note",
      header: "Примечание", hideByDefault: true,
      wrap: true,
      cell: (row) => row.note || "—",
      sortValue: (row) => row.note,
    },
    {
      id: "status",
      header: "Статус", card: "value",
      cell: (row) => (
        <div className="flex flex-col items-start gap-1 py-1">
          <div className="flex items-center gap-2">
            <Badge tone={row.status === "posted" ? "sold" : "overdue"}>{row.status === "posted" ? "Проведена" : "Ликвидирована"}</Badge>
            {row.status === "posted" && can.liquidate ? (
              // Ликвидация — редкое действие: красная кнопка в каждой строке уходит в меню. Нажатие по строке выбирает накладную.
              <span onClick={(event) => event.stopPropagation()}>
                <ActionMenu
                  className="h-11 px-2 text-[12px] md:h-7"
                  items={[
                    {
                      label: "Ликвидировать",
                      tone: "danger",
                      onSelect: () => {
                        setReason("");
                        setLiquidateError("");
                        setLiquidateId(row.id);
                      },
                    },
                  ]}
                />
              </span>
            ) : null}
          </div>
          {row.liquidationReason ? <div className="max-w-[240px] text-[12px] leading-4 text-secondary">{row.liquidationReason}</div> : null}
        </div>
      ),
      sortValue: (row) => row.status,
    },
  ];

  async function submitInvoice(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const lines = draft.lines.map((line) => ({
      material: line.material.trim(),
      unit: line.unit.trim(),
      quantity: parseDecimal(line.quantity),
      price: parseDecimal(line.price),
    }));
    const headerOk = Boolean(draft.projectId && draft.counterpartyId && draft.supplierDoc.trim() && /^\d{4}-\d{2}-\d{2}$/.test(draft.date));
    const linesOk = lines.length > 0 && lines.every((line) => line.material && line.unit && line.quantity > 0 && line.price >= 0);
    if (!headerOk || !linesOk) {
      setFormError("Укажите входящий номер и в каждой строке материал, единицу, количество больше нуля и цену.");
      return;
    }
    const first = lines[0];
    if (!first) return;
    if (draft.settlement === "paid" && !paidAccountId) {
      setFormError("Выберите счёт оплаты накладной");
      return;
    }
    setSaving(true);
    const result = await actions.postInvoice({
      projectId: draft.projectId,
      counterpartyId: draft.counterpartyId,
      supplierDoc: draft.supplierDoc.trim(),
      settlement: draft.settlement,
      currency: draft.currency,
      accountId: draft.settlement === "paid" ? paidAccountId : undefined,
      material: first.material,
      unit: first.unit,
      quantity: first.quantity,
      price: first.price,
      date: draft.date,
      note: draft.note.trim(),
      lines,
    });
    setSaving(false);
    if (!result.ok) {
      setFormError(result.reason);
      return;
    }
    setOpenedId(actions.getState().invoices[0]?.id ?? null);
    setDraft(blankInvoice(state.today, draft.projectId, draft.counterpartyId));
    setFormError("");
    setCreating(false);
  }

  async function confirmLiquidate(event: FormEvent) {
    event.preventDefault();
    if (liquidating) return;
    const text = reason.trim();
    if (!liquidateId || !text) return;
    setLiquidating(true);
    const result = await actions.liquidateInvoice(liquidateId, text);
    setLiquidating(false);
    if (!result.ok) {
      setLiquidateError(result.reason);
      return;
    }
    setLiquidateId(null);
    setReason("");
    setLiquidateError("");
  }

  function printInvoice(row: (typeof state.invoices)[number]) {
    const head: [string, string][] = [
      ["Организация", state.tenant.name],
      ["Номер", row.number],
      ["Дата", formatDate(row.date)],
      ["Поставщик", counterpartyById(state, row.counterpartyId)?.name ?? "—"],
      ["Документ поставщика", row.supplierDoc],
      ["Объект (склад)", projectById(state, row.projectId)?.name ?? "—"],
      ["Расчёт", row.settlement === "debt" ? "В долг, оплата позже" : "Оплачена сразу"],
    ];
    if (row.note) head.push(["Примечание", row.note]);
    if (row.status !== "posted") head.push(["Статус", `Ликвидирована: ${row.liquidationReason ?? "причина не указана"}`]);
    const headHtml = head.map(([label, value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join("");
    const linesHtml = row.lines
      .map((line, index) => `<tr><td class="num">${index + 1}</td><td>${escapeHtml(line.material)}</td><td>${escapeHtml(line.unit)}</td><td class="num right">${escapeHtml(formatQty(line.quantity))}</td><td class="num right">${escapeHtml(formatMoney(line.price, line.currency))}</td><td class="num right">${escapeHtml(formatMoney(mul2(line.quantity, line.price), line.currency))}</td></tr>`)
      .join("");
    openPrint(
      `Накладная ${row.number}`,
      `<h1>Приходная накладная</h1><table><tbody>${headHtml}</tbody></table>
<table><thead><tr><th>N</th><th>Материал</th><th>Ед.</th><th class="right">Кол-во</th><th class="right">Цена</th><th class="right">Сумма</th></tr></thead><tbody>${linesHtml}</tbody></table>
<p>Итого: <b>${escapeHtml(formatMoney(row.amount, row.currency))}</b><br>Сумма прописью: ${escapeHtml(amountInWords(row.amount, row.currency))}</p>
<p style="margin-top:18px">Сдал ____________________&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Принял (кладовщик) ____________________</p>`,
      { kind: "invoice", id: row.id },
    );
  }

  function openMeta(row: (typeof state.invoices)[number]) {
    setMetaId(row.id);
    setMetaSupplierDoc(row.supplierDoc);
    setMetaNote(row.note);
    setMetaError("");
  }

  async function saveMeta(event: FormEvent) {
    event.preventDefault();
    if (!metaId || metaSaving) return;
    const supplierDoc = metaSupplierDoc.trim();
    if (!supplierDoc) {
      setMetaError("Укажите входящий номер");
      return;
    }
    setMetaSaving(true);
    const result = await actions.updateInvoice(metaId, { supplierDoc, note: metaNote.trim() });
    setMetaSaving(false);
    if (!result.ok) {
      setMetaError(result.reason);
      return;
    }
    setMetaId(null);
    setMetaError("");
  }

  return (
    <>
      <PageHeader
        title="Накладные"
        actions={
          can.create ? (
            <Button variant="primary" onClick={() => {
              setDraft(blankInvoice(state.today, state.projects[0]?.id ?? "", state.counterparties[0]?.id ?? ""));
              setFormError("");
              setCreating(true);
            }}>
              + Накладная
            </Button>
          ) : null
        }
      />
      <div className="page-controls">
      <Tabs
        variant="segmented"
        label="Статус накладной"
        tabs={[
          { id: "posted", label: "Активные", count: state.invoices.filter((row) => row.status === "posted").length },
          { id: "liquidated", label: "Ликвидированные", count: state.invoices.filter((row) => row.status !== "posted").length },
          { id: "all", label: "Все", count: state.invoices.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      <Filters activeCount={range.from || range.to ? 1 : 0} onReset={() => setRange({ from: "", to: "" })}>
        <PeriodFilter today={state.today} from={range.from} to={range.to} onChange={setRange} />
      </Filters>
      </div>
      <DataTable compactTools exportName={can.export ? "invoices" : undefined} initialQuery={findTerm} rows={(tab === "all" ? state.invoices : state.invoices.filter((row) => (tab === "posted") === (row.status === "posted"))).filter(inRange)} columns={columns} getRowId={(row) => row.id} onRowClick={(row) => setOpenedId(row.id)} empty="Нет накладных" />
      {opened ? (
        <div ref={detailRef} className="scroll-mb-4">
        <Panel className="mt-3 px-3 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[13px] font-medium text-ink">Строки {opened.number}</div>
            <div className="flex flex-wrap gap-2">
              {can.export ? <Button onClick={() => printInvoice(opened)}>Печать накладной</Button> : null}
              {can.edit && opened.status === "posted" ? <Button onClick={() => openMeta(opened)}>Изменить реквизиты</Button> : null}
            </div>
          </div>
          <ul className="mt-2 flex flex-col gap-1">
            {opened.lines.map((line, index) => (
              <li key={`${opened.id}-${index}`} className="flex items-baseline justify-between gap-3 border-b border-line py-1 text-[13px] text-ink last:border-b-0">
                <span>
                  <span className="num text-secondary">{index + 1}. </span>
                  {line.material}
                </span>
                <span className="num whitespace-nowrap">
                  {formatQty(line.quantity)} {line.unit} · {formatMoney(line.price, line.currency)} · {formatMoney(mul2(line.quantity, line.price), line.currency)}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        </div>
      ) : (
        <p className="mt-2 text-[12px] text-secondary">Выберите накладную, чтобы увидеть строки.</p>
      )}
      <Modal
        open={creating}
        title="Приходная накладная"
        onClose={() => {
          setCreating(false);
          setFormError("");
        }}
        footer={
          <>
            <Button
              onClick={() => {
                setCreating(false);
                setFormError("");
              }}
            >
              Отмена
            </Button>
            <Button type="submit" form="post-invoice" variant="primary" disabled={saving}>
              {saving ? "Провожу…" : "Провести"}
            </Button>
          </>
        }
      >
        <form id="post-invoice" className="grid grid-cols-2 gap-3" onSubmit={submitInvoice}>
          <SelectField label="ЖК" value={draft.projectId} onChange={(event) => patchDraft({ projectId: event.target.value })}>
            {state.projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Поставщик" value={draft.counterpartyId} onChange={(event) => patchDraft({ counterpartyId: event.target.value })}>
            {state.counterparties.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </SelectField>
          <TextField label="Входящий номер" value={draft.supplierDoc} onChange={(event) => patchDraft({ supplierDoc: event.target.value })} autoComplete="off" />
          <TextField label="Дата" type="date" value={draft.date} onChange={(event) => patchDraft({ date: event.target.value })} />
          <SelectField label="Расчёт" value={draft.settlement} onChange={(event) => patchDraft({ settlement: event.target.value as InvoiceSettlement })}>
            <option value="debt">в долг</option>
            <option value="paid">оплачено</option>
          </SelectField>
          <SelectField label="Валюта" value={draft.currency} onChange={(event) => patchDraft({ currency: event.target.value as Currency, accountId: "" })}>
            <option value="USD">USD</option>
            <option value="TJS">TJS</option>
          </SelectField>
          {draft.settlement === "paid" ? (
            <SelectField className="col-span-2" label="Счёт оплаты" value={paidAccountId} onChange={(event) => patchDraft({ accountId: event.target.value })}>
              {paidAccounts.length === 0 ? <option value="">Нет счёта в {draft.currency}</option> : null}
              {paidAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {account.balance.toFixed(2)}
                </option>
              ))}
            </SelectField>
          ) : null}
          <div className="col-span-2 flex flex-col gap-3">
            {draft.lines.map((line, index) => (
              <div key={line.key} className="grid grid-cols-2 gap-3 border border-line p-3" style={{ borderRadius: "var(--r-ctl)" }}>
                <div className="col-span-2 flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-ink">Строка {index + 1}</span>
                  {draft.lines.length > 1 ? (
                    <Button variant="ghost" onClick={() => removeLine(line.key)}>
                      Убрать
                    </Button>
                  ) : null}
                </div>
                <TextField className="col-span-2" label="Материал" value={line.material} onChange={(event) => patchLine(line.key, { material: event.target.value })} autoComplete="off" />
                <TextField label="Ед." value={line.unit} onChange={(event) => patchLine(line.key, { unit: event.target.value })} list="invoice-units" autoComplete="off" />
                <NumberField label="Кол-во" value={line.quantity} onChange={(event) => patchLine(line.key, { quantity: event.target.value })} autoComplete="off" />
                <NumberField className="col-span-2" label="Цена за единицу, в валюте накладной" value={line.price} onChange={(event) => patchLine(line.key, { price: event.target.value })} autoComplete="off" />
              </div>
            ))}
            <div>
              <Button onClick={addLine}>Добавить строку</Button>
            </div>
          </div>
          <datalist id="invoice-units">
            <option value="т" />
            <option value="м³" />
            <option value="шт" />
            <option value="мешок" />
            <option value="м" />
          </datalist>
          <TextArea className="col-span-2" label="Примечание" rows={2} value={draft.note} onChange={(event) => patchDraft({ note: event.target.value })} />
          {formError ? <p className="col-span-2 text-[12px] text-bad-ink" role="alert">{formError}</p> : null}
        </form>
      </Modal>
      <Modal
        open={liquidateTarget !== null}
        title={liquidateTarget ? `Ликвидировать ${liquidateTarget.number}` : "Ликвидировать накладную"}
        onClose={() => {
          setLiquidateId(null);
          setReason("");
          setLiquidateError("");
        }}
        footer={
          <>
            <Button
              onClick={() => {
                setLiquidateId(null);
                setReason("");
                setLiquidateError("");
              }}
            >
              Отмена
            </Button>
            <Button type="submit" form="liquidate-invoice" variant="danger" disabled={!reason.trim() || liquidating}>
              {liquidating ? "Ликвидирую…" : "Ликвидировать"}
            </Button>
          </>
        }
      >
        <form id="liquidate-invoice" onSubmit={confirmLiquidate}>
          <TextArea label="Причина" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Почему накладная снимается" />
          <p className="mt-2 text-[12px] text-secondary">Без причины документ не снимается. Склад уменьшится на строки этой накладной.</p>
          {liquidateError ? <p className="mt-2 text-[12px] text-bad-ink" role="alert">{liquidateError}</p> : null}
        </form>
      </Modal>
      <Modal
        open={metaTarget !== null}
        title={metaTarget ? `Реквизиты ${metaTarget.number}` : "Реквизиты накладной"}
        onClose={() => {
          setMetaId(null);
          setMetaError("");
        }}
        footer={
          <>
            <Button
              onClick={() => {
                setMetaId(null);
                setMetaError("");
              }}
            >
              Отмена
            </Button>
            <Button type="submit" form="invoice-meta" variant="primary" disabled={metaSaving}>
              {metaSaving ? "Сохраняю…" : "Сохранить"}
            </Button>
          </>
        }
      >
        <form id="invoice-meta" className="grid gap-3" onSubmit={saveMeta}>
          <TextField label="Входящий номер" value={metaSupplierDoc} onChange={(event) => setMetaSupplierDoc(event.target.value)} autoComplete="off" />
          <TextArea label="Примечание" rows={3} value={metaNote} onChange={(event) => setMetaNote(event.target.value)} />
          <p className="text-[12px] leading-5 text-secondary">
            Меняются только реквизиты документа. Суммы, склад и касса фиксируются при проведении, а снимаются ликвидацией.
          </p>
          {metaError ? <p className="text-[12px] text-bad-ink" role="alert">{metaError}</p> : null}
        </form>
      </Modal>
    </>
  );
}
