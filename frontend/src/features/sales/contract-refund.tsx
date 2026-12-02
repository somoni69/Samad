"use client";

import { useState, type FormEvent } from "react";
import { accountById, amountInWords, formatDate, formatMoney, round2, sub2, sum2, type Contract } from "@wedom/shared";
import { Alert, Badge, Button, NumberField, SelectField, TextField } from "@wedom/ui";
import { apiPost, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useCan } from "@/lib/permissions";
import { useAppState } from "@/lib/app-state";
import { escapeHtml, openPrint } from "@/features/print/open-print";
import { parseAmount } from "@/features/finance/convert";

/** Refund orders are cash expenses with this id prefix and the contract id (API `REFUND_PREFIX`). */
export const REFUND_PREFIX = "cash-refund-";

/**
 * Возврат покупателю по расторгнутому договору (только живая CRM). Деньги уходят расходным ордером возврата со
 * счёта в валюте договора; больше, чем покупатель заплатил и ещё не получил назад, вернуть нельзя.
 */
export function ContractRefund({ contract, paid, clientName }: { contract: Contract; paid: number; clientName: string }) {
  const state = useAppState();
  const can = useCan("contracts");
  const cashCan = useCan("cashbox");
  const currency = contract.currency;
  const refunds = state.cashTx
    .filter((tx) => tx.contractId === contract.id && tx.id.startsWith(REFUND_PREFIX))
    .sort((a, b) => b.txDate.localeCompare(a.txDate) || b.number.localeCompare(a.number));
  const refunded = sum2(refunds.filter((tx) => tx.status === "posted").map((tx) => tx.amount));
  const left = Math.max(0, round2(sub2(paid, refunded)));
  const accounts = state.accounts.filter((account) => account.currency === currency);

  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState("");
  const [date, setDate] = useState(state.today);
  const [purpose, setPurpose] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function start() {
    const richest = [...accounts].sort((a, b) => b.balance - a.balance)[0];
    setAmount(String(left));
    setAccountId(richest?.id ?? "");
    setDate(state.today);
    setPurpose(`Возврат по договору ${contract.number}${clientName ? `, ${clientName}` : ""}`);
    setError("");
    setOpen(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const value = parseAmount(amount);
    if (!(value > 0)) return setError("Укажите сумму больше нуля");
    if (value > left + 0.001) return setError(`Вернуть можно не больше ${formatMoney(left, currency)}`);
    if (!accountId) return setError(`Нет счёта в ${currency}: добавьте его в справочнике «Счета»`);
    if (!date) return setError("Укажите дату");
    if (!purpose.trim()) return setError("Укажите основание");
    setSaving(true);
    setError("");
    try {
      await apiPost(`/contracts/${encodeURIComponent(contract.id)}/refund`, { amount: value, accountId, date, purpose: purpose.trim() });
      await refreshDomains(["cash", "contracts", "payments"]);
      setOpen(false);
    } catch (reason) {
      setError(reasonOf(reason));
    } finally {
      setSaving(false);
    }
  }

  function print(id: string) {
    const tx = refunds.find((row) => row.id === id);
    if (!tx) return;
    const rows: [string, string][] = [
      ["Организация", state.tenant.name],
      ["Расходный ордер", tx.number],
      ["Дата", formatDate(tx.txDate)],
      ["Получатель", clientName || "—"],
      ["Договор", `${contract.number} от ${formatDate(contract.signedDate)}, расторгнут`],
      ["Со счёта", (accountById(state, tx.accountId)?.name ?? "—")],
      ["Сумма возврата", formatMoney(tx.amount, tx.currency)],
      ["Сумма прописью", amountInWords(tx.amount, tx.currency)],
      ["Основание", tx.purpose],
    ];
    const body = rows.map(([label, value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join("");
    openPrint(
      `Возврат ${contract.number} ${tx.number}`,
      `<h1>Возврат денежных средств покупателю</h1><table><tbody>${body}</tbody></table>
<p style="margin-top:18px">Выдал кассир ____________________&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Получатель ____________________</p>`,
      { kind: "refund", id: tx.id },
    );
  }

  if (paid <= 0 && refunds.length === 0) return null;

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <div className="text-[13px] font-medium text-ink">Возврат покупателю</div>
      <dl className="grid grid-cols-3 gap-x-3 gap-y-1">
        <Figure label="Оплачено" value={formatMoney(paid, currency)} />
        <Figure label="Возвращено" value={formatMoney(refunded, currency)} />
        <Figure label="Осталось вернуть" value={formatMoney(left, currency)} />
      </dl>
      {refunds.length ? (
        <ul className="flex flex-col">
          {refunds.map((tx) => (
            <li key={tx.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-1.5 text-[13px] last:border-b-0">
              <span className="inline-flex flex-wrap items-center gap-2">
                <span className="num">{formatDate(tx.txDate)}</span>
                <span className="num text-secondary">{tx.number}</span>
                <span className="text-secondary">{(accountById(state, tx.accountId)?.name ?? "—")}</span>
                {tx.status === "liquidated" ? (
                  <span title={tx.liquidationReason ?? undefined}>
                    <Badge tone="overdue">Ликвидирован</Badge>
                  </span>
                ) : null}
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="num">{formatMoney(tx.amount, tx.currency)}</span>
                {can.export ? (
                  <Button variant="secondary" className="h-9 px-2 md:h-7" onClick={() => print(tx.id)}>
                    Печать
                  </Button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {can.liquidate && left > 0.001 ? (
        open ? (
          <form className="grid grid-cols-2 gap-2" onSubmit={submit}>
            <NumberField label="Сумма" value={amount} onChange={(event) => setAmount(event.target.value)} autoFocus />
            <TextField label="Дата" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            <SelectField label="Со счёта" className="col-span-2" value={accountId} onChange={(event) => setAccountId(event.target.value)}>
              {accounts.length ? null : <option value="">Нет счёта в {currency}</option>}
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {formatMoney(account.balance, account.currency)}
                </option>
              ))}
            </SelectField>
            <TextField label="Основание" className="col-span-2" value={purpose} onChange={(event) => setPurpose(event.target.value)} />
            <p className="col-span-2 text-[12px] leading-4 text-secondary">
              Проводится расходным ордером по статье «Возврат покупателям». Отменить возврат — ликвидировать этот ордер в «Кассе»
              {cashCan.liquidate ? "" : " (нужно право на ликвидацию в кассе)"}.
            </p>
            {error ? <Alert className="col-span-2">{error}</Alert> : null}
            <div className="col-span-2 flex justify-end gap-2">
              <Button onClick={() => setOpen(false)} disabled={saving}>
                Отмена
              </Button>
              <Button variant="primary" type="submit" disabled={saving}>
                {saving ? "Провожу…" : "Провести возврат"}
              </Button>
            </div>
          </form>
        ) : (
          <div>
            <Button variant="primary" onClick={start}>
              Оформить возврат
            </Button>
          </div>
        )
      ) : null}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[12px] text-secondary">{label}</dt>
      <dd className="num text-[13px] text-ink">{value}</dd>
    </div>
  );
}
