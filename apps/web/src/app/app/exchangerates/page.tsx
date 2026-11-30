"use client";

import { useState } from "react";
import { currentRate, formatDateTime, formatRate, rateJumpPercent, rateSpreadProblem, sellPriceOf, sellQuoteOf, type ExchangeRate } from "@wedom/shared";
import { Alert, Button, DataTable, Filters, Modal, NumberField, PageHeader, PeriodFilter, Tabs, focusFirstInvalid, type DataColumn } from "@wedom/ui";
import { parseDecimal } from "@/features/directories/parse";
import { announceDone } from "@/lib/action-feedback";
import { apiDelete, apiPatch, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";

type RateRow = ExchangeRate & { n: number };

// Обе цены — как на табло обменника: сомони за 1 доллар. Продажа хранится долларами за сомони (≈ 0,09), и вводить её
// так приходилось вручную через 1 / 10,95 — с потерей знаков.
const COLUMNS: DataColumn<RateRow>[] = [
  {
    id: "n",
    header: "№",
    numeric: true,
    width: "64px",
    sortValue: (row) => row.n,
    cell: (row) => row.n,
  },
  {
    id: "at",
    header: "Дата и время",
    numeric: true,
    card: "title",
    width: "168px",
    sortValue: (row) => row.effectiveFrom,
    cell: (row) => formatDateTime(row.effectiveFrom),
  },
  {
    id: "buy",
    header: "Покупка $, с.",
    numeric: true,
    sortValue: (row) => row.buyUsdToTjs,
    cell: (row) => formatRate(row.buyUsdToTjs),
  },
  {
    id: "sell",
    header: "Продажа $, с.",
    numeric: true,
    sortValue: (row) => sellPriceOf(row.sellTjsToUsd),
    exportValue: (row) => formatRate(sellPriceOf(row.sellTjsToUsd)),
    cell: (row) =>
      rateSpreadProblem(row.buyUsdToTjs, row.sellTjsToUsd) ? (
        <span className="text-bad-ink" title="Продажа дешевле покупки">
          {formatRate(sellPriceOf(row.sellTjsToUsd))}
        </span>
      ) : (
        formatRate(sellPriceOf(row.sellTjsToUsd))
      ),
  },
  {
    id: "author",
    header: "Создал",
    sortValue: (row) => row.createdBy,
    cell: (row) => row.createdBy,
  },
];

/** A quote typed by hand: a number above zero with at most four decimals, as the column keeps it. */
function quoteProblem(raw: string, what: string): string | null {
  const text = raw.trim().replace(/\s/g, "");
  if (!text) return `Укажите ${what}`;
  if (!/^\d+(?:[.,]\d+)?$/.test(text)) return "Введите число, например 10,85";
  if (!/^\d+(?:[.,]\d{1,4})?$/.test(text)) return "Не больше четырёх знаков после запятой";
  const value = parseDecimal(text);
  if (value == null || !(value > 0)) return "Курс должен быть больше нуля";
  return null;
}

export default function ExchangeRatesPage() {
  const state = useDemo();
  const can = useCan("exchangerates");
  const live = useDataMode() === "live";
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ExchangeRate | null>(null);
  const [tab, setTab] = useState("all");
  const [range, setRange] = useState({ from: "", to: "" });
  const latest = currentRate(state);
  const chronological = [...state.rates].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom) || a.id.localeCompare(b.id));
  const numbered = chronological
    .map((rate, index) => ({ ...rate, n: index + 1 }))
    .reverse();
  const inPeriod = numbered.filter((row) => (!range.from || row.effectiveFrom.slice(0, 10) >= range.from) && (!range.to || row.effectiveFrom.slice(0, 10) <= range.to));
  const rows = inPeriod.filter((row) => tab === "all" || (tab === "current") === (row.id === latest?.id));
  const losing = latest ? rateSpreadProblem(latest.buyUsdToTjs, latest.sellTjsToUsd) : null;

  return (
    <>
      <PageHeader
        title="Курс валют"
        actions={
          can.create ? (
            <Button variant="primary" onClick={() => setCreating(true)}>
              + Курс
            </Button>
          ) : null
        }
      />
      {losing && latest ? (
        <Alert className="mb-3">
          Действующий курс продаёт доллар дешевле, чем покупает: покупка {formatRate(latest.buyUsdToTjs)}, продажа{" "}
          {formatRate(sellPriceOf(latest.sellTjsToUsd))} с. На каждом обмене сомони на доллары касса теряет деньги — внесите новый курс.
        </Alert>
      ) : null}
      <div className="page-controls">
      <Tabs
        variant="segmented"
        label="Вид курсов"
        tabs={[
          { id: "all", label: "Все", count: inPeriod.length },
          { id: "current", label: "Действующий", count: inPeriod.filter((row) => row.id === latest?.id).length },
          { id: "archive", label: "Архив", count: inPeriod.filter((row) => row.id !== latest?.id).length },
        ]}
        value={tab}
        onChange={setTab}
      />
      <Filters activeCount={range.from || range.to ? 1 : 0} onReset={() => setRange({ from: "", to: "" })}>
        <PeriodFilter today={state.today} from={range.from} to={range.to} onChange={setRange} />
      </Filters>
      </div>
      <DataTable
        compactTools
        exportName={can.export ? "exchangerates" : undefined}
        rows={rows}
        columns={COLUMNS}
        getRowId={(row) => row.id}
        empty="Нет курсов"
        onRowClick={live && can.edit ? (row) => setEditing(row) : undefined}
      />
      {creating || editing ? (
        <RateModal
          key={editing?.id ?? "new"}
          rate={editing}
          current={latest ?? null}
          isCurrent={editing !== null && editing.id === latest?.id}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
        />
      ) : null}
    </>
  );
}

function RateModal({ rate, current, isCurrent, onClose }: { rate: ExchangeRate | null; current: ExchangeRate | null; isCurrent: boolean; onClose: () => void }) {
  const actions = useDemoActions();
  const [buy, setBuy] = useState(rate ? String(rate.buyUsdToTjs).replace(".", ",") : "");
  const [sell, setSell] = useState(rate ? String(sellPriceOf(rate.sellTjsToUsd)).replace(".", ",") : "");
  const [errors, setErrors] = useState<{ buy?: string; sell?: string }>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  // Архивный курс уже посчитал документы: его только смотрят или удаляют.
  const archived = rate !== null && !isCurrent;
  const buyValue = quoteProblem(buy, "курс покупки") ? null : parseDecimal(buy);
  const sellValue = sell.trim() === "" || quoteProblem(sell, "курс продажи") ? null : parseDecimal(sell);
  const base = rate && isCurrent ? null : current;
  const jump = buyValue && base ? rateJumpPercent(buyValue, base.buyUsdToTjs) : 0;
  const spread = buyValue && sellValue ? sellValue - buyValue : null;

  function close() {
    setError("");
    onClose();
  }

  async function submit() {
    if (saving || deleting || archived) return;
    const found: { buy?: string; sell?: string } = {};
    const buyProblem = quoteProblem(buy, "курс покупки");
    if (buyProblem) found.buy = buyProblem;
    if (sell.trim() !== "") {
      const sellProblem = quoteProblem(sell, "курс продажи");
      if (sellProblem) found.sell = sellProblem;
    }
    if (!found.buy && !found.sell && buyValue && sellValue) {
      const loss = rateSpreadProblem(buyValue, sellQuoteOf(sellValue));
      if (loss) found.sell = loss;
    }
    if (found.buy || found.sell) {
      setErrors(found);
      focusFirstInvalid();
      return;
    }
    if (!buyValue) return;
    setSaving(true);
    setError("");
    try {
      if (rate) {
        // Пустая продажа — по цене покупки; иначе — то, что указано. Отдельно не трогаем: сервер оставит свою.
        await apiPatch(`/cash/rates/${encodeURIComponent(rate.id)}`, { buyUsdToTjs: buyValue, sellUsdToTjs: sellValue ?? buyValue });
        await refreshDomains(["cash", "audit"]);
        announceDone("Курс исправлен");
      } else {
        const result = await actions.addExchangeRate(buyValue, sellValue ?? undefined);
        if (!result.ok) {
          setError(result.reason);
          setSaving(false);
          return;
        }
      }
      onClose();
    } catch (reason) {
      setError(reasonOf(reason));
      setSaving(false);
    }
  }

  async function remove() {
    if (!rate) return;
    setDeleting(true);
    setError("");
    try {
      await apiDelete(`/cash/rates/${encodeURIComponent(rate.id)}`);
      await refreshDomains(["cash", "audit"]);
      announceDone("Запись курса удалена");
      onClose();
    } catch (reason) {
      setError(reasonOf(reason));
      setConfirmDelete(false);
      setDeleting(false);
    }
  }

  return (
    <Modal
      open
      title={rate ? (archived ? "Архивный курс" : "Действующий курс") : "Новый курс"}
      onClose={close}
      footer={
        rate && confirmDelete ? (
          <>
            <span className="mr-auto text-[12px] text-bad-ink">Запись курса будет удалена без возможности восстановления.</span>
            <Button onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="danger" onClick={remove} disabled={deleting}>
              {deleting ? "Удаляю…" : "Удалить безвозвратно"}
            </Button>
          </>
        ) : (
          <>
            {rate ? (
              <span className="mr-auto">
                <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={saving || isCurrent}>
                  Удалить курс
                </Button>
              </span>
            ) : null}
            <Button onClick={close} disabled={deleting}>
              {archived ? "Закрыть" : "Отмена"}
            </Button>
            {archived ? null : (
              <Button variant="primary" disabled={saving || deleting} onClick={submit}>
                {saving ? "Сохраняю…" : "Сохранить"}
              </Button>
            )}
          </>
        )
      }
    >
      <div className="grid gap-3">
        <NumberField
          label="Покупка $, сомони за 1 $"
          value={buy}
          disabled={archived}
          error={errors.buy}
          hint={jump > 10 && base ? `Отличается от действующего курса ${formatRate(base.buyUsdToTjs)} на ${jump.toLocaleString("ru-RU", { maximumFractionDigits: 1 })} %: проверьте число` : undefined}
          onChange={(event) => {
            setBuy(event.target.value);
            setErrors((prev) => ({ ...prev, buy: undefined, sell: prev.sell?.startsWith("Продажа") ? undefined : prev.sell }));
          }}
          autoComplete="off"
          autoFocus={!archived}
        />
        <NumberField
          label="Продажа $, сомони за 1 $"
          value={sell}
          disabled={archived}
          error={errors.sell}
          hint={
            sell.trim() === ""
              ? "Пусто — доллары продаются по цене покупки"
              : spread !== null && spread >= 0 && buyValue
                ? `Разница с покупкой ${formatRate(spread)} с. (${(spread / buyValue * 100).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} %)`
                : undefined
          }
          onChange={(event) => {
            setSell(event.target.value);
            setErrors((prev) => ({ ...prev, sell: undefined }));
          }}
          autoComplete="off"
        />
        <p className="text-[12px] leading-5 text-secondary">
          По покупке считаются приход долларов в сомони и весь учёт, по продаже — обмен сомони на доллары в кассе. Продажа не
          может быть дешевле покупки.
        </p>
        {rate ? (
          <p className="text-[12px] leading-5 text-secondary">
            Внесён <span className="num">{formatDateTime(rate.effectiveFrom)}</span>.{" "}
            {isCurrent
              ? "Это действующий курс: исправить можно, удалить нельзя — внесите новый."
              : "Архивный курс не меняют: по нему уже посчитаны документы. Документы хранят свой курс, поэтому запись можно удалить."}
          </p>
        ) : null}
        {error ? <Alert>{error}</Alert> : null}
      </div>
    </Modal>
  );
}
