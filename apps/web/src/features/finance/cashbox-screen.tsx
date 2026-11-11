"use client";

import { useMemo, useState } from "react";
import {
  accountById,
  DEFAULT_USD_TO_TJS,
  formatDate,
  formatMoney,
  round2,
  round4,
  sellOf,
  type CashTransaction,
  type CashType,
  type Currency,
} from "@wedom/shared";
import { ActionMenu, Badge, Button, DataTable, Filters, KpiGrid, Modal, NumberField, PageHeader, PeriodFilter, Select, SelectField, Tabs, TextField, type DataColumn, type MenuItem } from "@wedom/ui";
import { apiPatch, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
import { useFindTerm } from "@/lib/find-param";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { useCan } from "@/lib/permissions";
import { escapeHtml, openPrint } from "@/features/print/open-print";
import { cashOrderHtml, cashOrderTitle } from "./cash-order";
import { cashStatement, cashStatementHtml } from "./cash-statement";
import { parseAmount } from "./convert";
import { downloadCsv } from "./csv";
import { Money } from "./display";
import { ACCOUNT_TYPE_LABEL, CASH_TYPE_LABEL } from "./labels";
import { cashAccountsLabel, projectLabel, txParty } from "./lookup";

interface CashDraft {
  accountId: string;
  counterAccountId: string;
  projectId: string;
  categoryId: string;
  counterpartyId: string;
  amount: string;
  currency: Currency;
  purpose: string;
  txDate: string;
}

const EMPTY_DRAFT: CashDraft = {
  accountId: "",
  counterAccountId: "",
  projectId: "",
  categoryId: "",
  counterpartyId: "",
  amount: "",
  currency: "TJS",
  purpose: "",
  txDate: "",
};

const MODE_TITLE: Record<CashType, string> = {
  income: "Приход",
  expense: "Расход",
  exchange: "Обмен",
  transfer: "Перевод",
};

/** One wording for the order status in the journal print and in the CSV export. */
function statusLabel(tx: CashTransaction): string {
  return tx.status === "liquidated" ? "Ликвидирован" : "Проведён";
}

export function CashboxScreen() {
  const state = useDemo();
  const actions = useDemoActions();
  const live = useDataMode() === "live";
  const [mode, setMode] = useState<CashType | null>(null);
  const [draft, setDraft] = useState<CashDraft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState("");
  const [liquidateId, setLiquidateId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [liquidateError, setLiquidateError] = useState("");
  const [accountFilter, setAccountFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState<"" | CashType>("");
  const [projectFilter, setProjectFilter] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editTarget, setEditTarget] = useState<CashTransaction | null>(null);
  const [editPurpose, setEditPurpose] = useState("");
  const [editProjectId, setEditProjectId] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editCounterpartyId, setEditCounterpartyId] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const [statementOpen, setStatementOpen] = useState(false);
  const [statementAccountId, setStatementAccountId] = useState("");
  const [statementRange, setStatementRange] = useState({ from: "", to: "" });
  const can = useCan("cashbox");
  const findTerm = useFindTerm();
  const manualOrder = (tx: CashTransaction) => !tx.paymentId && !/^cash-(inv|payr|house)-/.test(tx.id);

  const rows = useMemo(() => {
    return state.cashTx
      .filter((tx) => (accountFilter ? tx.accountId === accountFilter || tx.counterAccountId === accountFilter : true))
      .filter((tx) => (typeFilter ? tx.type === typeFilter : true))
      .filter((tx) => (projectFilter ? tx.projectId === projectFilter : true))
      .filter((tx) => (!range.from || tx.txDate.slice(0, 10) >= range.from) && (!range.to || tx.txDate.slice(0, 10) <= range.to))
      .sort((a, b) => b.txDate.localeCompare(a.txDate) || b.number.localeCompare(a.number));
  }, [state.cashTx, accountFilter, typeFilter, projectFilter, range]);

  const selected = rows.find((tx) => tx.id === selectedId) ?? null;
  const printDisabled = selected ? selected.status !== "posted" : rows.length === 0;
  const needsCounter = mode === "exchange" || mode === "transfer";
  const target = state.cashTx.find((tx) => tx.id === liquidateId);

  // При фильтре по счёту зачётная сторона перевода/обмена показывает остаток именно этого счёта, а не главного.
  function remainderOf(tx: CashTransaction): { value: number; currency: Currency; name: string } {
    const main = accountById(state, tx.accountId);
    if (accountFilter && tx.counterAccountId === accountFilter && tx.counterBalanceAfter != null) {
      const counter = accountById(state, accountFilter);
      return { value: tx.counterBalanceAfter, currency: counter?.currency ?? tx.currency, name: counter?.name ?? "—" };
    }
    return { value: tx.balanceAfter, currency: main?.currency ?? tx.currency, name: main?.name ?? "—" };
  }
  const categories = state.categories.filter((category) => {
    if (mode === "income") return category.kind === "income";
    if (mode === "expense") return category.kind === "expense";
    return true;
  });

  // Живой обмен: второй счёт выбирается только в подходящей валюте — отказ сервера становится невозможным.
  const counterOptions = state.accounts.filter((account) => {
    if (account.id === draft.accountId) return false;
    if (!live || !needsCounter) return true;
    const first = accountById(state, draft.accountId);
    if (!first) return true;
    return mode === "exchange" ? account.currency !== first.currency : account.currency === first.currency;
  });

  // Превью обмена повторяет расчёт сервера: продажа сомони идёт по курсу продажи, покупка — по курсу покупки.
  const exchangePreview = (() => {
    if (!live || mode !== "exchange") return null;
    const amount = parseAmount(draft.amount);
    const first = accountById(state, draft.accountId);
    const second = accountById(state, draft.counterAccountId);
    if (!(amount > 0) || !first || !second || first.currency === second.currency) return null;
    const day = (draft.txDate || state.today).slice(0, 10);
    const quote = state.rates
      .filter((rate) => rate.effectiveFrom.slice(0, 10) <= day)
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom) || b.id.localeCompare(a.id))[0];
    const buy = quote && quote.buyUsdToTjs > 0 ? quote.buyUsdToTjs : DEFAULT_USD_TO_TJS;
    const sell = quote && quote.sellTjsToUsd > 0 ? quote.sellTjsToUsd : sellOf(buy);
    const incoming = first.currency === "TJS" ? round2(amount / round4(1 / sell)) : round2(amount * buy);
    const rateText = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 4 }).format(first.currency === "TJS" ? sell : buy);
    return {
      outgoing: formatMoney(amount, first.currency),
      incoming: formatMoney(incoming, second.currency),
      firstName: first.name,
      secondName: second.name,
      quote: first.currency === "TJS" ? `курс продажи ${rateText} $ за 1 с.` : `курс покупки ${rateText} с. за 1 $`,
      day: formatDate(day),
    };
  })();

  function patchDraft(partial: Partial<CashDraft>) {
    setDraft((prev) => ({ ...prev, ...partial }));
  }

  function openMode(next: CashType) {
    const account = state.accounts[0];
    setMode(next);
    setFormError("");
    setDraft({
      accountId: account?.id ?? "",
      counterAccountId: "",
      projectId: "",
      categoryId: "",
      counterpartyId: "",
      amount: "",
      currency: account?.currency ?? "TJS",
      purpose: "",
      txDate: state.today,
    });
  }

  function setAccount(accountId: string) {
    const account = accountById(state, accountId);
    setDraft((prev) => {
      let counterAccountId = prev.counterAccountId === accountId ? "" : prev.counterAccountId;
      // В живом контуре второй счёт обязан подходить под тип операции — при смене первого сбрасываем неподходящий.
      if (live && counterAccountId && account && needsCounter) {
        const counter = accountById(state, counterAccountId);
        const fits = mode === "exchange" ? counter?.currency !== account.currency : counter?.currency === account.currency;
        if (!fits) counterAccountId = "";
      }
      return {
        ...prev,
        accountId,
        currency: account?.currency ?? prev.currency,
        counterAccountId,
      };
    });
  }

  async function submitCash() {
    if (!mode || saving) return;
    const amount = parseAmount(draft.amount);
    if (!draft.txDate) {
      setFormError("Укажите дату");
      return;
    }
    if (!draft.accountId) {
      setFormError("Выберите счёт");
      return;
    }
    if (!(amount > 0)) {
      setFormError("Укажите сумму больше нуля");
      return;
    }
    if (!draft.purpose.trim()) {
      setFormError("Укажите назначение");
      return;
    }
    if (needsCounter && !draft.counterAccountId) {
      setFormError("Выберите второй счёт");
      return;
    }
    if (needsCounter && draft.counterAccountId === draft.accountId) {
      setFormError("Второй счёт должен отличаться от первого");
      return;
    }
    setSaving(true);
    const result = await actions.postCash({
      type: mode,
      accountId: draft.accountId,
      counterAccountId: needsCounter ? draft.counterAccountId : undefined,
      projectId: draft.projectId || undefined,
      categoryId: draft.categoryId || undefined,
      counterpartyId: draft.counterpartyId || undefined,
      amount,
      currency: draft.currency,
      purpose: draft.purpose.trim(),
      txDate: draft.txDate,
    });
    setSaving(false);
    if (!result.ok) {
      setFormError(result.reason);
      return;
    }
    setMode(null);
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
    setLiquidateId(null);
    setReason("");
    setLiquidateError("");
  }

  function openEdit(tx: CashTransaction) {
    setEditTarget(tx);
    setEditPurpose(tx.purpose);
    setEditProjectId(tx.projectId ?? "");
    setEditCategoryId(tx.categoryId ?? "");
    setEditCounterpartyId(tx.counterpartyId ?? "");
    setEditError("");
  }

  async function submitEdit() {
    if (!editTarget || editSaving) return;
    if (!editPurpose.trim()) {
      setEditError("Укажите назначение");
      return;
    }
    setEditSaving(true);
    setEditError("");
    try {
      await apiPatch(`/cash/${encodeURIComponent(editTarget.id)}`, {
        purpose: editPurpose.trim(),
        projectId: editProjectId || null,
        categoryId: editCategoryId || null,
        counterpartyId: editCounterpartyId || null,
      });
      await refreshDomains(["cash"]);
      setEditTarget(null);
    } catch (reason) {
      setEditError(reasonOf(reason));
    } finally {
      setEditSaving(false);
    }
  }

  function printOrder(tx: CashTransaction) {
    openPrint(cashOrderTitle(tx), cashOrderHtml(state, tx), { kind: "cash", id: tx.id });
  }

  function printJournal() {
    // The journal lists liquidated orders too, so the paper copy has to say which ones are cancelled.
    const body = rows
      .map((tx) => {
        const status = tx.liquidationReason ? `${statusLabel(tx)}: ${tx.liquidationReason}` : statusLabel(tx);
        return `<tr><td class="num">${escapeHtml(tx.number)}</td><td class="num">${escapeHtml(formatDate(tx.txDate))}</td><td>${escapeHtml(CASH_TYPE_LABEL[tx.type])}</td><td>${escapeHtml(cashAccountsLabel(state, tx))}</td><td class="num right">${escapeHtml(formatMoney(tx.amount, tx.currency))}</td><td>${escapeHtml(tx.purpose)}</td><td>${escapeHtml(status)}</td></tr>`;
      })
      .join("");
    openPrint(
      "Журнал кассы",
      `<h1>Журнал кассы</h1>
<table>
<thead><tr><th>Номер</th><th>Дата</th><th>Тип</th><th>Счёт</th><th class="right">Сумма</th><th>Назначение</th><th>Статус</th></tr></thead>
<tbody>${body}</tbody>
</table>`,
    );
  }

  function printCash() {
    if (selected?.status === "posted") {
      printOrder(selected);
      return;
    }
    if (!selected) printJournal();
  }

  function openStatement() {
    setStatementAccountId(accountFilter || state.accounts[0]?.id || "");
    setStatementRange(range);
    setStatementOpen(true);
  }

  function printStatement() {
    if (!statementAccountId) return;
    const model = cashStatement(state, statementAccountId, statementRange.from, statementRange.to);
    openPrint("Оборот кассы", cashStatementHtml(state, model, statementRange.from, statementRange.to));
    setStatementOpen(false);
  }

  function exportCsv() {
    downloadCsv("касса.csv", [
      ["Дата", "Номер", "Тип", "Статус", "Счёт", "Объект", "Статья / контрагент", "Сумма", "Валюта", "Остаток после", "Назначение", "Причина"],
      ...rows.map((tx) => {
        const rem = remainderOf(tx);
        return [
          formatDate(tx.txDate),
          tx.number,
          CASH_TYPE_LABEL[tx.type],
          statusLabel(tx),
          cashAccountsLabel(state, tx),
          projectLabel(state, tx.projectId),
          txParty(state, tx),
          formatMoney(tx.amount, tx.currency),
          tx.currency,
          formatMoney(rem.value, rem.currency),
          tx.purpose,
          tx.liquidationReason ?? "",
        ];
      }),
    ]);
  }

  const allColumns: DataColumn<CashTransaction>[] = [
    {
      id: "number",
      header: "№ ордера",
      width: "112px",
      sortValue: (row) => row.number,
      // Номер может прийти из старых записей длиннее обычного: без предела он раздувает колонку и уводит «Сумму» за экран.
      cell: (row) => (
        <span className="num block max-w-28 truncate whitespace-nowrap" title={row.number}>
          {row.number}
        </span>
      ),
    },
    {
      id: "date",
      header: "Дата", card: "value",
      width: "104px",
      sortValue: (row) => row.txDate,
      cell: (row) => <span className="num whitespace-nowrap">{formatDate(row.txDate)}</span>,
    },
    {
      id: "type",
      header: "Тип", card: "value",
      width: "168px",
      sortValue: (row) => row.type,
      cell: (row) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          {CASH_TYPE_LABEL[row.type]}
          {row.id === selectedId ? <Badge tone="neutral">Выбран</Badge> : null}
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
      sortValue: (row) => cashAccountsLabel(state, row),
      cell: (row) => cashAccountsLabel(state, row),
    },
    {
      id: "project",
      header: "Объект",
      // ЖК выбирается сверху; колонка нужна при просмотре всех комплексов, поэтому открывается из «Колонок».
      hideByDefault: true,
      sortValue: (row) => projectLabel(state, row.projectId),
      cell: (row) => projectLabel(state, row.projectId) || "—",
    },
    {
      id: "party",
      header: "Статья / контрагент", card: "title",
      sortValue: (row) => txParty(state, row),
      cell: (row) => <span title={row.purpose}>{txParty(state, row) || "—"}</span>,
    },
    {
      id: "amount",
      header: "Сумма", card: "value",
      numeric: true,
      width: "132px",
      sortValue: (row) => row.amount,
      cell: (row) => <Money value={row.amount} currency={row.currency} />,
    },
    {
      id: "balance",
      header: "Остаток после", card: "value",
      numeric: true,
      width: "140px",
      sortValue: (row) => remainderOf(row).value,
      cell: (row) => {
        const rem = remainderOf(row);
        return (
          <span title={`Остаток счёта «${rem.name}» после операции`}>
            <Money value={rem.value} currency={rem.currency} />
          </span>
        );
      },
    },
    {
      id: "action",
      header: "Действия",
      width: "96px",
      cell: (row) => {
        if (row.status !== "posted") return "—";
        // Две кнопки в каждой строке занимали 220 px и повторялись по 50 раз на странице: теперь одно меню.
        const items: MenuItem[] = [];
        if (live && can.edit && manualOrder(row)) items.push({ label: "Изменить", onSelect: () => openEdit(row) });
        if (can.liquidate) {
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
        if (!items.length) return "—";
        // Нажатие по строке выбирает ордер; меню в строке выбора не меняет.
        return (
          <span onClick={(event) => event.stopPropagation()}>
            <ActionMenu items={items} className="h-11 px-2 text-[12px] md:h-7" />
          </span>
        );
      },
    },
  ];
  // № ордера — live only: it is what the printed ПКО/РКО, the audit log and the bank statement quote, and the
  // CSV already carries it. The demo journal keeps its original columns.
  const columns = allColumns.filter(
    (column) => (column.id !== "number" || live) && (column.id !== "action" || can.liquidate || (live && can.edit)),
  );

  // Два ежедневных действия остаются на виду, редкие и выгрузки — под «Ещё».
  const moreActions: MenuItem[] = [
    ...(can.create
      ? [
          { label: "Обмен валюты", onSelect: () => openMode("exchange") },
          { label: "Перевод между счетами", onSelect: () => openMode("transfer") },
        ]
      : []),
    ...(can.export
      ? [
          { label: "Оборот по счёту", onSelect: openStatement, disabled: !state.accounts.length },
          { label: "Печать журнала", onSelect: printCash, disabled: printDisabled },
          { label: "Скачать CSV", onSelect: exportCsv },
        ]
      : []),
  ];
  const countOfType = (type: CashType) => state.cashTx.filter((tx) => tx.type === type).length;
  // Тип операции переключают вкладки: прежний отдельный select «Тип» делал то же самое.
  const typeTabs = [
    { id: "", label: "Все операции", count: state.cashTx.length },
    { id: "income", label: "Поступления", count: countOfType("income") },
    { id: "expense", label: "Расходы", count: countOfType("expense") },
    ...(countOfType("exchange") > 0 || typeFilter === "exchange" ? [{ id: "exchange", label: "Обмены", count: countOfType("exchange") }] : []),
    ...(countOfType("transfer") > 0 || typeFilter === "transfer" ? [{ id: "transfer", label: "Переводы", count: countOfType("transfer") }] : []),
  ];
  const activeFilters = (accountFilter ? 1 : 0) + (projectFilter ? 1 : 0) + (range.from || range.to ? 1 : 0);

  return (
    <>
      <PageHeader
        title="Касса"
        actions={
          <>
            {can.create ? (
              <>
                <Button variant="primary" onClick={() => openMode("income")}>+ Приход</Button>
                <Button onClick={() => openMode("expense")}>- Расход</Button>
              </>
            ) : null}
            <ActionMenu items={moreActions} />
          </>
        }
      />
      <KpiGrid
        items={state.accounts.map((account) => ({
          label: account.name,
          value: formatMoney(account.balance, account.currency),
          hint: ACCOUNT_TYPE_LABEL[account.type],
        }))}
      />
      <div className="page-controls">
      <Tabs variant="segmented" label="Тип операций" tabs={typeTabs} value={typeFilter} onChange={(id) => setTypeFilter(id as "" | CashType)} />
      <Filters
        activeCount={activeFilters}
        onReset={() => {
          setAccountFilter("");
          setProjectFilter("");
          setRange({ from: "", to: "" });
        }}
        primary={
          // Без подписи над полем: «Все счета» и так говорит, что это; подпись добавляла 24 px высоты ряду, и на ноутбуке
          // таблице оставалось шесть строк.
          <div className="w-full md:w-64">
            <Select aria-label="Счёт" value={accountFilter} onChange={(event) => setAccountFilter(event.currentTarget.value)}>
              <option value="">Все счета</option>
              {state.accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </Select>
          </div>
        }
      >
        <SelectField label="Объект" className="w-full md:w-52" value={projectFilter} onChange={(event) => setProjectFilter(event.currentTarget.value)}>
          <option value="">Все объекты</option>
          {state.projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </SelectField>
        <PeriodFilter today={state.today} from={range.from} to={range.to} onChange={setRange} />
      </Filters>
      </div>
      <DataTable
        compactTools
        initialQuery={findTerm}
        rows={rows}
        columns={columns}
        getRowId={(row) => row.id}
        empty="Нет ордеров"
        onRowClick={(row) => setSelectedId((current) => (current === row.id ? null : row.id))}
      />

      <Modal
        open={mode !== null}
        title={mode ? MODE_TITLE[mode] : "Ордер"}
        onClose={() => setMode(null)}
        footer={
          <>
            <Button onClick={() => setMode(null)}>Отмена</Button>
            <Button variant="primary" type="submit" form="cash-form" disabled={!state.accounts.length || saving}>
              {saving ? "Провожу…" : "Провести"}
            </Button>
          </>
        }
      >
        <form
          id="cash-form"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            submitCash();
          }}
        >
          <TextField label="Дата" type="date" value={draft.txDate} onChange={(event) => patchDraft({ txDate: event.currentTarget.value })} />
          <SelectField label="Счёт" value={draft.accountId} onChange={(event) => setAccount(event.currentTarget.value)}>
            {state.accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </SelectField>
          {live ? (
            <TextField label="Валюта ордера" value={draft.currency} disabled hint="Валюта следует за счётом" />
          ) : (
            <SelectField
              label="Валюта ордера"
              value={draft.currency}
              onChange={(event) => {
                const value = event.currentTarget.value;
                if (value === "USD" || value === "TJS") patchDraft({ currency: value });
              }}
            >
              <option value="USD">USD</option>
              <option value="TJS">TJS</option>
            </SelectField>
          )}
          <NumberField label="Сумма" value={draft.amount} onChange={(event) => patchDraft({ amount: event.currentTarget.value })} autoFocus />
          {needsCounter ? (
            <SelectField
              label="Второй счёт"
              className="sm:col-span-2"
              value={draft.counterAccountId}
              onChange={(event) => patchDraft({ counterAccountId: event.currentTarget.value })}
            >
              <option value="">Выберите счёт</option>
              {counterOptions.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {account.currency}
                </option>
              ))}
            </SelectField>
          ) : null}
          {needsCounter ? (
            <p className="sm:col-span-2 text-[12px] leading-4 text-secondary">
              {mode === "exchange"
                ? exchangePreview
                  ? `Спишется ${exchangePreview.outgoing} со счёта «${exchangePreview.firstName}», зачислится ${exchangePreview.incoming} на «${exchangePreview.secondName}» — ${exchangePreview.quote} Курс на ${exchangePreview.day}.`
                  : "Сумма списывается с первого счёта. На второй зачисляется эквивалент по текущему курсу: из долларов в сомони или наоборот."
                : "Сумма списывается с первого счёта и зачисляется на второй тем же числом."}
            </p>
          ) : null}
          <SelectField label="Объект" value={draft.projectId} onChange={(event) => patchDraft({ projectId: event.currentTarget.value })}>
            <option value="">Без объекта</option>
            {state.projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Статья" value={draft.categoryId} onChange={(event) => patchDraft({ categoryId: event.currentTarget.value })}>
            <option value="">Без статьи</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Контрагент"
            className="sm:col-span-2"
            value={draft.counterpartyId}
            onChange={(event) => patchDraft({ counterpartyId: event.currentTarget.value })}
          >
            <option value="">Без контрагента</option>
            {state.counterparties.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Назначение"
            className="sm:col-span-2"
            value={draft.purpose}
            onChange={(event) => patchDraft({ purpose: event.currentTarget.value })}
          />
          {formError ? <p className="sm:col-span-2 text-[12px] text-bad-ink" role="alert">{formError}</p> : null}
        </form>
      </Modal>

      <Modal
        open={Boolean(editTarget)}
        title={editTarget ? `Изменить ${editTarget.number}` : "Изменить ордер"}
        onClose={() => {
          if (editSaving) return;
          setEditTarget(null);
          setEditError("");
        }}
        footer={
          <>
            <Button disabled={editSaving} onClick={() => setEditTarget(null)}>
              Отмена
            </Button>
            <Button variant="primary" disabled={editSaving} onClick={() => void submitEdit()}>
              {editSaving ? "Сохраняю…" : "Сохранить"}
            </Button>
          </>
        }
      >
        {editTarget ? (
          <div className="grid gap-3">
            <p className="text-[12px] leading-5 text-secondary">
              {formatDate(editTarget.txDate)} · {CASH_TYPE_LABEL[editTarget.type]} ·{" "}
              <span className="num">{formatMoney(editTarget.amount, editTarget.currency)}</span>. Сумма, дата и счета проведённого ордера
              не меняются.
            </p>
            <TextField label="Назначение" value={editPurpose} onChange={(event) => setEditPurpose(event.target.value)} autoFocus />
            <SelectField label="Объект" value={editProjectId} onChange={(event) => setEditProjectId(event.target.value)}>
              <option value="">Без объекта</option>
              {state.projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </SelectField>
            <SelectField label="Статья" value={editCategoryId} onChange={(event) => setEditCategoryId(event.target.value)}>
              <option value="">Без статьи</option>
              {state.categories
                .filter((category) => editTarget.type === "income" || editTarget.type === "expense" ? category.kind === editTarget.type : true)
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
            </SelectField>
            <SelectField label="Контрагент" value={editCounterpartyId} onChange={(event) => setEditCounterpartyId(event.target.value)}>
              <option value="">Без контрагента</option>
              {state.counterparties.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </SelectField>
            {editError ? <p className="text-[12px] text-bad-ink" role="alert">{editError}</p> : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(target)}
        title={target ? `Ликвидировать ${target.number}` : "Ликвидация"}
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
            <Button variant="danger" type="submit" form="liquidate-form" disabled={saving}>
              {saving ? "Ликвидирую…" : "Ликвидировать"}
            </Button>
          </>
        }
      >
        {target ? (
          <form
            id="liquidate-form"
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              submitLiquidation();
            }}
          >
            <div className="text-[13px] text-secondary">
              <div>
                {formatDate(target.txDate)} · {CASH_TYPE_LABEL[target.type]} · {cashAccountsLabel(state, target)}
              </div>
              <div className="mt-1 text-ink">
                <Money value={target.amount} currency={target.currency} />
              </div>
              <div className="mt-1">{target.purpose}</div>
            </div>
            <TextField label="Причина" value={reason} onChange={(event) => setReason(event.currentTarget.value)} autoFocus />
            {liquidateError ? <p className="text-[12px] text-bad-ink" role="alert">{liquidateError}</p> : null}
          </form>
        ) : null}
      </Modal>

      <Modal
        open={statementOpen}
        title="Оборот кассы"
        onClose={() => setStatementOpen(false)}
        footer={
          <>
            <Button onClick={() => setStatementOpen(false)}>Отмена</Button>
            <Button variant="primary" onClick={printStatement} disabled={!statementAccountId}>
              Печать оборота
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <SelectField label="Счёт" value={statementAccountId} onChange={(event) => setStatementAccountId(event.currentTarget.value)}>
            {state.accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name} · {account.currency}
              </option>
            ))}
          </SelectField>
          <PeriodFilter today={state.today} from={statementRange.from} to={statementRange.to} onChange={setStatementRange} />
          <p className="text-[12px] leading-5 text-secondary">
            Приход и расход по счёту за период, остаток на начало и на конец. Обмен и перевод попадают в оборот с обеих сторон.
          </p>
        </div>
      </Modal>
    </>
  );
}
