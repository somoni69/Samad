"use client";

import { useState } from "react";
import { clientById, formatDate, formatMoney } from "@wedom/shared";
import { Alert, Badge, Button, Modal, NumberField, SelectField, TextField, focusFirstInvalid } from "@wedom/ui";
import { run } from "@/lib/action-feedback";
import { useRecords } from "@/lib/records";
import { useAppState, useActions } from "@/lib/app-state";
import { useCan } from "@/lib/permissions";

type OnlinePayment = {
  contractId: string;
  contractNumber: string;
  clientName: string;
  amount: number;
  currency: "USD" | "TJS";
  reference: string;
  date: string;
  status: "review" | "accepted" | "rejected";
};

/** Online payments waiting for a decision. These are notes about transfers the client says they made (no payment gateway is connected): accepting posts a normal payment. */
export function useOnlineReviewCount() {
  const records = useRecords<OnlinePayment>("online_payment");
  return records.items.filter((row) => row.data.status === "review").length;
}

export function OnlinePaymentsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const state = useAppState();
  const actions = useActions();
  const can = useCan("income");
  const records = useRecords<OnlinePayment>("online_payment");
  const [contractId, setContractId] = useState("");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [accountByKey, setAccountByKey] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ contract?: string; amount?: string }>({});

  const contracts = state.contracts.filter((row) => row.status === "active");
  const items = [...records.items].reverse();

  async function add() {
    const contract = contracts.find((row) => row.id === contractId);
    const value = Number(amount.replace(/\s/g, "").replace(",", "."));
    if (!contract || !(value > 0)) {
      setFieldErrors({
        contract: contract ? undefined : "Выберите договор",
        amount: value > 0 ? undefined : amount.trim() ? "Сумма должна быть числом больше нуля" : "Укажите сумму перевода",
      });
      focusFirstInvalid();
      return;
    }
    try {
      await records.save({
        contractId: contract.id,
        contractNumber: contract.number,
        clientName: clientById(state, contract.clientId)?.fullName ?? "",
        amount: value,
        currency: contract.currency as "USD" | "TJS",
        reference: reference.trim(),
        date: state.today,
        status: "review",
      });
      setAmount("");
      setReference("");
      setError("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Не удалось сохранить");
    }
  }

  async function decide(key: string, row: OnlinePayment, status: "accepted" | "rejected") {
    if (status === "accepted") {
      const matching = state.accounts.filter((account) => account.currency === row.currency);
      const accountId = accountByKey[key] ?? (matching.length === 1 ? matching[0].id : "");
      if (matching.length === 0) {
        setError(`Нет счёта в ${row.currency}. Добавьте его в справочнике «Счета».`);
        return;
      }
      if (!accountId) {
        setError("Выберите счёт, на который поступил перевод");
        return;
      }
      const result = await run(
        actions.postPayment({
          contractId: row.contractId,
          amount: row.amount,
          paidAt: state.today,
          paymentType: "installment",
          purpose: `Онлайн-оплата ${row.reference}`.trim(),
          accountId,
        }),
        setError,
      );
      // A refused payment must not be stamped «accepted» in the review list.
      if (!result.ok) return;
    }
    await records.save({ ...row, status }, key);
  }

  return (
    <Modal open={open} title="Онлайн-оплаты на разборе" onClose={onClose} footer={<Button onClick={onClose}>Закрыть</Button>}>
      <p className="mb-3 text-[12px] leading-4 text-muted">Платёжный шлюз не подключён: здесь записи о переводах, о которых сообщил клиент. «Принять» проводит обычный платёж по договору.</p>
      {can.edit ? (
        <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_120px_1fr_auto] sm:items-end">
        <SelectField label="Договор" value={contractId} error={fieldErrors.contract} onChange={(event) => { setContractId(event.target.value); setFieldErrors((prev) => ({ ...prev, contract: undefined })); }}>
          <option value="">Выберите</option>
          {contracts.slice(0, 200).map((row) => (
            <option key={row.id} value={row.id}>
              {row.number} · {clientById(state, row.clientId)?.fullName ?? ""}
            </option>
          ))}
        </SelectField>
        <NumberField label="Сумма" value={amount} error={fieldErrors.amount} onChange={(event) => { setAmount(event.target.value); setFieldErrors((prev) => ({ ...prev, amount: undefined })); }} />
        <TextField label="Номер перевода" value={reference} onChange={(event) => setReference(event.target.value)} />
        <Button variant="primary" onClick={add}>
          Добавить
        </Button>
        </div>
      ) : null}
      {error ? <Alert className="mb-2">{error}</Alert> : null}
      {items.length === 0 ? <p className="py-6 text-center text-[13px] text-secondary">Записей нет</p> : null}
      <ul className="grid gap-2">
        {items.map((row) => (
          <li key={row.key} className="flex flex-wrap items-center justify-between gap-2 border border-line px-3 py-2 text-[13px]" style={{ borderRadius: "var(--r-ctl)" }}>
            <div className="min-w-0">
              <div className="font-medium text-ink">
                {row.data.clientName || "—"} · <span className="num">{row.data.contractNumber}</span>
              </div>
              <div className="text-[12px] text-secondary">
                <span className="num">{formatMoney(row.data.amount, row.data.currency)}</span> · {formatDate(row.data.date)} {row.data.reference ? `· ${row.data.reference}` : ""}
              </div>
            </div>
            {row.data.status === "review" ? (
              can.edit ? (
                <div className="flex flex-wrap items-center gap-2">
                  {can.create && state.accounts.filter((account) => account.currency === row.data.currency).length > 1 ? (
                    <SelectField
                      className="w-44"
                      value={accountByKey[row.key] ?? ""}
                      onChange={(event) => setAccountByKey((current) => ({ ...current, [row.key]: event.target.value }))}
                    >
                      <option value="">Счёт зачисления…</option>
                      {state.accounts
                        .filter((account) => account.currency === row.data.currency)
                        .map((account) => (
                          <option key={account.id} value={account.id}>
                            {account.name}
                          </option>
                        ))}
                    </SelectField>
                  ) : null}
                  {can.create ? (
                    <Button variant="primary" onClick={() => decide(row.key, row.data, "accepted")}>
                      Принять
                    </Button>
                  ) : null}
                  <Button onClick={() => decide(row.key, row.data, "rejected")}>Отклонить</Button>
                </div>
              ) : null
            ) : (
              <Badge tone={row.data.status === "accepted" ? "sold" : "overdue"}>{row.data.status === "accepted" ? "Принято" : "Отклонено"}</Badge>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
