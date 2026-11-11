"use client";

import { useMemo, useState } from "react";
import {
  accountById,
  formatDate,
  formatMoney,
  sum2,
  type CashTransaction,
  type CashType,
} from "@wedom/shared";
import { ActionMenu, Badge, Button, DataTable, Filters, Modal, NumberField, PageHeader, PeriodFilter, SelectField, Tabs, TextField, type DataColumn, type MenuItem } from "@wedom/ui";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { useDataMode } from "@/lib/data-mode";
import { useFindTerm, useJumpApply } from "@/lib/find-param";
import { formatStatAmount, formatStatInt, usePublishHeaderStats } from "@/lib/header-stats";
import { useCan } from "@/lib/permissions";
import { escapeHtml, openPrint } from "@/features/print/open-print";
import { cashOrderHtml, cashOrderTitle } from "./cash-order";
import { downloadCsv } from "./csv";
import { parseAmount } from "./convert";
import { Money } from "./display";
import { formatCurrencyTotals } from "./labels";
import { accountLabel, categoryLabel, projectLabel } from "./lookup";

interface OrderDraft {
  accountId: string;
  txDate: string;
  amount: string;
  purpose: string;
  projectId: string;
  categoryId: string;
  counterpartyId: string;
}

const EMPTY_ORDER: OrderDraft = {
  accountId: "",
  txDate: "",
  amount: "",
  purpose: "",
  projectId: "",
  categoryId: "",
  counterpartyId: "",
};

const TAB_LABEL: Record<string, string> = { posted: "активные", liquidated: "ликвидированные", all: "все" };

export function CashJournal({
  kind,
  title,
}: {
  kind: Extract<CashType, "income" | "expense">;
  title: string;
}) {
  const state = useDemo();
  const actions = useDemoActions();
  const live = useDataMode() === "live";
  const can = useCan(kind === "income" ? "receipts" : "expenses");
  const findTerm = useFindTerm();
  const cashCan = useCan("cashbox");
  const [projectId, setProjectId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [tab, setTab] = useState("posted");
  const [range, setRange] = useState({ from: "", to: "" });
  // Вкладка по умолчанию показывает проведённые ордера, а найденный палитрой ликвидированный живёт на
  // «Ликвидированных»: без перехода на нужную вкладку человек видел пустой журнал там, где запись найдена.
  useJumpApply((jump) => {
    if (!jump.find) return;
    const hit = state.cashTx.find((tx) => tx.type === kind && tx.number === jump.find);
    if (hit) setTab(hit.status === "liquidated" ? "liquidated" : "posted");
  });
  const [liquidateId, setLiquidateId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [liquidateError, setLiquidateError] = useState("");
  const [saving, setSaving] = useState(false);
  const categories = state.categories.filter((category) => category.kind === kind);
  const target = state.cashTx.find((tx) => tx.id === liquidateId);

  const filtered = useMemo(() => {
    return state.cashTx
      .filter((tx) => tx.type === kind)
      .filter((tx) => (projectId ? tx.projectId === projectId : true))
      .filter((tx) => (categoryId ? tx.categoryId === categoryId : true))
      .filter((tx) => (!range.from || tx.txDate.slice(0, 10) >= range.from) && (!range.to || tx.txDate.slice(0, 10) <= range.to))
      .sort((a, b) => b.txDate.localeCompare(a.txDate) || b.number.localeCompare(a.number));
  }, [state.cashTx, kind, projectId, categoryId, range]);

  const posted = filtered.filter((tx) => tx.status === "posted");
  const liquidated = filtered.filter((tx) => tx.status === "liquidated");
  const exported = tab === "posted" ? posted : tab === "liquidated" ? liquidated : filtered;
  // The header always shows the money the journal actually moved; liquidated orders count nowhere, in any tab.
  const exportedUsd = sum2(posted.map((tx) => tx.amountUsd));
  const exportedTjs = sum2(posted.map((tx) => tx.amountTjs));

  usePublishHeaderStats(
    [
      { label: "Кол-во", value: formatStatInt(exported.length) },
      { label: "USD", value: formatStatAmount(exportedUsd), tone: "success" },
      { label: "TJS", value: formatStatAmount(exportedTjs), tone: "info" },
    ],
    kind === "income" ? "receipts" : "expenses",
  );

  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<OrderDraft>(EMPTY_ORDER);
  const [formError, setFormError] = useState("");
  const [posting, setPosting] = useState(false);
  // The order is issued through the cashbox engine, so the right to post it is the cashbox one.
  const canIssue = can.create && cashCan.create;
  const draftAccount = accountById(state, draft.accountId);

  function openCreate() {
    const account = state.accounts[0];
    setDraft({ ...EMPTY_ORDER, accountId: account?.id ?? "", txDate: state.today });
    setFormError("");
    setCreating(true);
  }

  function closeCreate() {
    if (posting) return;
    setCreating(false);
    setFormError("");
  }

  async function submitOrder() {
    if (posting) return;
    const amount = parseAmount(draft.amount);
    if (!draft.txDate) return setFormError("Укажите дату");
    if (!draft.accountId || !draftAccount) return setFormError("Выберите счёт");
    if (!(amount > 0)) return setFormError("Укажите сумму больше нуля");
    if (!draft.purpose.trim()) return setFormError("Укажите назначение");
    setPosting(true);
    const result = await actions.postCash({
      type: kind,
      accountId: draft.accountId,
      projectId: draft.projectId || undefined,
      categoryId: draft.categoryId || undefined,
      counterpartyId: draft.counterpartyId || undefined,
      amount,
      currency: draftAccount.currency,
      purpose: draft.purpose.trim(),
      txDate: draft.txDate,
    });
    setPosting(false);
    if (!result.ok) {
      setFormError(result.reason);
      return;
    }
    setCreating(false);
    setFormError("");
  }

  function printOrder(tx: CashTransaction) {
    openPrint(cashOrderTitle(tx), cashOrderHtml(state, tx), { kind: "cash", id: tx.id });
  }

  function printJournal() {
    const body = exported
      .map(
        (tx) =>
          `<tr><td class="num">${escapeHtml(tx.number)}</td><td class="num">${escapeHtml(formatDate(tx.txDate))}</td><td>${escapeHtml(accountLabel(state, tx.accountId) || "—")}</td><td>${escapeHtml(projectLabel(state, tx.projectId) || "—")}</td><td>${escapeHtml(categoryLabel(state, tx.categoryId) || "—")}</td><td class="num right">${escapeHtml(formatMoney(tx.amount, tx.currency))}</td><td>${escapeHtml(tx.purpose)}</td></tr>`,
      )
      .join("");
    openPrint(
      kind === "income" ? "Журнал приходных ордеров" : "Журнал расходных ордеров",
      `<h1>${kind === "income" ? "Журнал приходных ордеров" : "Журнал расходных ордеров"}</h1>
<table><thead><tr><th>Номер</th><th>Дата</th><th>Счёт</th><th>Объект</th><th>Статья</th><th class="right">Сумма</th><th>Назначение</th></tr></thead>
<tbody>${body || '<tr><td colspan="7">Ордеров нет</td></tr>'}</tbody></table>`,
    );
  }

  function closeLiquidation() {
    setLiquidateId(null);
    setReason("");
    setLiquidateError("");
  }

  async function submitLiquidation() {
    if (!liquidateId || saving) return;
    if (!reason.trim()) {
      setLiquidateError("Укажите причину ликвидации");
      return;
    }
    setSaving(true);
    const result = await actions.liquidateCash(liquidateId, reason.trim());
    setSaving(false);
    if (!result.ok) {
      setLiquidateError(result.reason);
      return;
    }
    closeLiquidation();
  }

  // Печать и ликвидация — одно меню: две кнопки в каждой строке занимали 230 px и уводили «Сумму» за экран.
  const canLiquidate = live && cashCan.liquidate;
  const actionColumn: DataColumn<CashTransaction> = {
    id: "action",
    header: "Действия",
    width: "96px",
    cell: (row) => {
      const items: MenuItem[] = [];
      if (can.export) items.push({ label: "Печать", onSelect: () => printOrder(row) });
      if (canLiquidate && row.status === "posted") {
        items.push({
          label: "Ликвидировать",
          tone: "danger",
          onSelect: () => {
            setLiquidateId(row.id);
            setReason("");
            setLiquidateError("");
          },
        });
      }
      return items.length ? <ActionMenu items={items} className="h-11 px-2 text-[12px] md:h-7" /> : "—";
    },
  };

  const columns: DataColumn<CashTransaction>[] = [
    {
      id: "number",
      header: kind === "income" ? "№ ПКО" : "№ РКО",
      width: "96px",
      sortValue: (row) => row.number,
      // Номер из старых записей может быть длиннее обычного: без предела он раздувает колонку и уводит «Сумму» за экран.
      cell: (row) => (
        <span className="num block max-w-28 truncate" title={row.number}>
          {row.number}
        </span>
      ),
    },
    {
      id: "date",
      header: "Дата", card: "value",
      width: "148px",
      sortValue: (row) => row.txDate,
      cell: (row) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <span className="num">{formatDate(row.txDate)}</span>
          {row.status === "liquidated" ? (
            <span title={row.liquidationReason ?? undefined}>
              <Badge tone="overdue">Ликвидирован</Badge>
            </span>
          ) : null}
        </span>
      ),
    },
    {
      id: "account",
      header: "Счёт", card: "sub",
      sortValue: (row) => accountLabel(state, row.accountId),
      cell: (row) => accountLabel(state, row.accountId) || "—",
    },
    {
      id: "project",
      header: "Объект",
      // Как в «Кассе»: ЖК выбирается сверху, колонка нужна при просмотре всех комплексов и открывается из «Колонок».
      hideByDefault: true,
      sortValue: (row) => projectLabel(state, row.projectId),
      cell: (row) => projectLabel(state, row.projectId) || "—",
    },
    {
      id: "category",
      header: "Статья", card: "title",
      sortValue: (row) => categoryLabel(state, row.categoryId),
      cell: (row) => categoryLabel(state, row.categoryId) || "—",
    },
    {
      id: "amount",
      header: "Сумма", card: "value",
      numeric: true,
      sortValue: (row) => row.amount,
      footer: (rows) => formatCurrencyTotals(rows.map((row) => ({ currency: row.currency, amount: row.amount }))),
      cell: (row) => <Money value={row.amount} currency={row.currency} />,
    },
    {
      id: "currency",
      header: "Валюта",
      // Валюта уже в «Сумме» (знак при числе); отдельная колонка только повторяет её.
      hideByDefault: true,
      width: "72px",
      sortValue: (row) => row.currency,
      cell: (row) => row.currency,
    },
    {
      id: "usd",
      header: "USD",
      numeric: true,
      sortValue: (row) => row.amountUsd,
      footer: (rows) => formatMoney(sum2(rows.map((row) => row.amountUsd)), "USD"),
      cell: (row) => <Money value={row.amountUsd} currency="USD" />,
    },
    {
      id: "tjs",
      header: "TJS",
      numeric: true,
      sortValue: (row) => row.amountTjs,
      footer: (rows) => formatMoney(sum2(rows.map((row) => row.amountTjs)), "TJS"),
      cell: (row) => <Money value={row.amountTjs} currency="TJS" />,
    },
    {
      id: "purpose",
      header: "Назначение",
      sortValue: (row) => row.purpose,
      cell: (row) => (
        <span className="block max-w-[280px] truncate" title={row.purpose}>
          {row.purpose || "—"}
        </span>
      ),
    },
    ...(can.export || canLiquidate ? [actionColumn] : []),
  ];

  function exportCsv() {
    // The file must contain what the screen shows: the active tab, not every order of the period.
    downloadCsv(`${kind === "income" ? "приходы" : "расходы"}-${TAB_LABEL[tab]}.csv`, [
      ["Дата", "Номер", "Статус", "Счёт", "Объект", "Статья", "Сумма", "Валюта", "USD", "TJS", "Назначение", "Причина"],
      ...exported.map((tx) => {
        const account = accountById(state, tx.accountId);
        return [
          formatDate(tx.txDate),
          tx.number,
          tx.status === "liquidated" ? "Ликвидирован" : "Проведён",
          account?.name ?? "",
          projectLabel(state, tx.projectId),
          categoryLabel(state, tx.categoryId),
          formatMoney(tx.amount, tx.currency),
          tx.currency,
          formatMoney(tx.amountUsd, "USD"),
          formatMoney(tx.amountTjs, "TJS"),
          tx.purpose,
          tx.liquidationReason ?? "",
        ];
      }),
    ]);
  }

  return (
    <>
      <PageHeader
        title={title}
        actions={
          canIssue ? (
            <Button variant="primary" onClick={openCreate}>
              {kind === "income" ? "Новый ПКО" : "Новый РКО"}
            </Button>
          ) : null
        }
      />
      <div className="page-controls">
      <Tabs
        variant="segmented"
        label="Статус ордера"
        tabs={[
          { id: "posted", label: "Активные", count: posted.length },
          { id: "liquidated", label: "Ликвидированные", count: liquidated.length },
          { id: "all", label: "Все", count: filtered.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      <Filters
        activeCount={(projectId ? 1 : 0) + (categoryId ? 1 : 0) + (range.from || range.to ? 1 : 0)}
        onReset={() => {
          setProjectId("");
          setCategoryId("");
          setRange({ from: "", to: "" });
        }}
      >
        <SelectField label="Объект" className="w-full md:w-56" value={projectId} onChange={(event) => setProjectId(event.currentTarget.value)}>
          <option value="">Все объекты</option>
          {state.projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Статья" className="w-full md:w-56" value={categoryId} onChange={(event) => setCategoryId(event.currentTarget.value)}>
          <option value="">Все статьи</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </SelectField>
        <PeriodFilter today={state.today} from={range.from} to={range.to} onChange={setRange} />
      </Filters>
      </div>
      {tab !== "posted" ? (
        <p className="mb-2 text-[12px] text-secondary">
          {tab === "liquidated" ? "Эти ордера не входят в итог проведённых." : "В суммах сверху учтены только проведённые ордера, ликвидированные — нет."}
        </p>
      ) : null}
      {/* Право на раздел и право на кассу — разные ячейки матрицы: «Приходы» можно открыть, не открывая «Кассу».
          Тогда журнал пуст не потому, что ордеров нет, а потому, что их не отдали — это надо сказать вслух. */}
      {live && !cashCan.view ? (
        <p className="mb-2 text-[12px] text-secondary" role="status">
          Ордера читаются из журнала кассы, а раздел «Касса» вам не открыт. Попросите директора открыть его —
          тогда здесь появятся проведённые документы.
        </p>
      ) : null}
      <DataTable
        initialQuery={findTerm}
        moreItems={can.export ? [{ label: "Печать журнала", onSelect: printJournal }, { label: "Скачать CSV", onSelect: exportCsv }] : undefined}
        rows={exported}
        columns={columns}
        getRowId={(row) => row.id}
        empty={
          live && !cashCan.view
            ? "Журнал кассы недоступен"
            : tab === "liquidated"
              ? "Нет ликвидированных"
              : kind === "income"
                ? "Нет проведённых приходов"
                : "Нет проведённых расходов"
        }
      />

      <Modal
        open={Boolean(target)}
        title={target ? `Ликвидировать ${target.number}` : "Ликвидация"}
        onClose={closeLiquidation}
        footer={
          <>
            <Button onClick={closeLiquidation} disabled={saving}>
              Отмена
            </Button>
            <Button variant="danger" onClick={() => void submitLiquidation()} disabled={saving}>
              {saving ? "Ликвидирую…" : "Ликвидировать"}
            </Button>
          </>
        }
      >
        {target ? (
          <div className="flex flex-col gap-3">
            <div className="text-[13px] text-secondary">
              <div>
                {formatDate(target.txDate)} · {accountLabel(state, target.accountId)}
              </div>
              <div className="mt-1 text-ink">
                <Money value={target.amount} currency={target.currency} />
              </div>
              <div className="mt-1">{target.purpose}</div>
            </div>
            <TextField label="Причина" value={reason} onChange={(event) => setReason(event.currentTarget.value)} autoFocus />
            <p className="text-[12px] leading-5 text-secondary">
              Ликвидация возвращает сумму на счёт и оставляет ордер в журнале. Ордер, созданный документом, сторнируется вместе с ним.
            </p>
            {liquidateError ? (
              <p className="border border-bad bg-bad-bg px-2 py-1.5 text-[13px] text-bad-ink" style={{ borderRadius: "var(--r-ctl)" }} role="alert">
                {liquidateError}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={creating}
        title={kind === "income" ? "Приходный кассовый ордер" : "Расходный кассовый ордер"}
        onClose={closeCreate}
        footer={
          <>
            <Button onClick={closeCreate} disabled={posting}>
              Отмена
            </Button>
            <Button variant="primary" type="submit" form="order-form" disabled={!state.accounts.length || posting}>
              {posting ? "Провожу…" : "Провести"}
            </Button>
          </>
        }
      >
        <form
          id="order-form"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submitOrder();
          }}
        >
          <TextField label="Дата" type="date" value={draft.txDate} onChange={(event) => setDraft({ ...draft, txDate: event.currentTarget.value })} />
          <SelectField label="Счёт" value={draft.accountId} onChange={(event) => setDraft({ ...draft, accountId: event.currentTarget.value })}>
            {state.accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name} · {account.currency}
              </option>
            ))}
          </SelectField>
          <NumberField label="Сумма" value={draft.amount} onChange={(event) => setDraft({ ...draft, amount: event.currentTarget.value })} autoFocus />
          <SelectField label="Статья" value={draft.categoryId} onChange={(event) => setDraft({ ...draft, categoryId: event.currentTarget.value })}>
            <option value="">Без статьи</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Объект" value={draft.projectId} onChange={(event) => setDraft({ ...draft, projectId: event.currentTarget.value })}>
            <option value="">Без объекта</option>
            {state.projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Контрагент" value={draft.counterpartyId} onChange={(event) => setDraft({ ...draft, counterpartyId: event.currentTarget.value })}>
            <option value="">Без контрагента</option>
            {state.counterparties.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </SelectField>
          <TextField label="Назначение" value={draft.purpose} onChange={(event) => setDraft({ ...draft, purpose: event.currentTarget.value })} />
          {draftAccount ? (
            <p className="text-[12px] leading-4 text-secondary">
              Ордер в {draftAccount.currency}: сумма {kind === "income" ? "зачислится на" : "спишется со"} счёт «{draftAccount.name}». Валюта следует за счётом.
            </p>
          ) : null}
          {formError ? (
            <p className="border border-bad bg-bad-bg px-2 py-1.5 text-[13px] text-bad-ink sm:col-span-2" style={{ borderRadius: "var(--r-ctl)" }} role="alert">
              {formError}
            </p>
          ) : null}
        </form>
      </Modal>
    </>
  );
}
