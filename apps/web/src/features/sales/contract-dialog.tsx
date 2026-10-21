"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import {
  blockById,
  clientById,
  contractFacts,
  employeeById,
  formatDate,
  formatMoney,
  projectById,
  scheduleStatus,
  unitById,
} from "@wedom/shared";
import { Badge, Button, Modal, NumberField, SelectField, TextField } from "@wedom/ui";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { useCan } from "@/lib/permissions";
import { SCHEDULE_LABEL, SCHEDULE_TONE } from "@/features/sales/labels";
import { PhoneActions } from "@/features/sales/phone-actions";

export function ContractDialog({ contractId, onClose }: { contractId: string | null; onClose: () => void }) {
  const state = useDemo();
  const contract = state.contracts.find((item) => item.id === contractId);
  return (
    <Modal open={Boolean(contract)} title={contract ? `Договор ${contract.number}` : "Договор"} onClose={onClose}>
      {contract ? <ContractBody key={contract.id} contractId={contract.id} /> : null}
    </Modal>
  );
}

function ContractBody({ contractId }: { contractId: string }) {
  const state = useDemo();
  const actions = useDemoActions();
  const can = useCan("income");
  const contract = state.contracts.find((item) => item.id === contractId);
  const [amount, setAmount] = useState("");
  const [paidAt, setPaidAt] = useState(state.today);
  const [purpose, setPurpose] = useState("Рассрочка");
  const [accountId, setAccountId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  if (!contract) return null;
  const currency = contract.currency;
  const cashAccounts = state.accounts.filter((item) => item.type === "cash" && item.currency === currency);
  const defaultAccountId = cashAccounts.length === 1 ? cashAccounts[0].id : "";

  const unit = unitById(state, contract.unitId);
  const block = blockById(state, unit?.blockId);
  const project = projectById(state, unit?.projectId);
  const client = clientById(state, contract.clientId);
  const manager = employeeById(state, contract.managerId);
  const facts = contractFacts(state, contract, state.today);
  const schedule = state.scheduleItems
    .filter((item) => item.contractId === contract.id)
    .sort((a, b) => a.installmentNumber - b.installmentNumber);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const value = Number(amount.trim().replace(/\s/g, "").replace(",", "."));
    if (!Number.isFinite(value) || value <= 0 || !paidAt) {
      setError("Укажите сумму и дату платежа");
      return;
    }
    if (cashAccounts.length === 0) {
      setError(`Нет кассового счёта в ${currency}. Добавьте его в справочнике «Счета».`);
      return;
    }
    const account = accountId || defaultAccountId;
    if (!account) {
      setError("Выберите кассу для проведения платежа");
      return;
    }
    setSaving(true);
    const result = await actions.postPayment({
      contractId,
      amount: value,
      paidAt,
      paymentType: "installment",
      purpose: purpose.trim() || "Рассрочка",
      accountId: account,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    setAmount("");
    setError("");
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="num text-[13px] text-ink">{contract.number}</p>
        <p className="mt-1 text-[13px] text-ink">{client?.fullName ?? "—"}</p>
        <div className="mt-1">
          <PhoneActions phone={client?.phone ?? ""} wrap />
        </div>
        <p className="mt-2 text-[12px] text-secondary">
          {project?.name ?? "—"} · {block?.name ?? "—"} · подъезд <span className="num">{unit?.entrance ?? "—"}</span> · этаж{" "}
          <span className="num">{unit?.floor ?? "—"}</span> · № <span className="num">{unit?.unitNumber ?? "—"}</span>
        </p>
        <p className="mt-1 text-[12px] text-secondary">
          Менеджер: {manager?.fullName ?? "—"} · от <span className="num">{formatDate(contract.signedDate)}</span>
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 sm:grid-cols-4">
        <Mini label="Выплачено" value={formatMoney(facts.paid, contract.currency)} />
        <Mini
          label="Долг"
          value={
            facts.overdue > 0 ? (
              <Badge tone="overdue">
                <span className="num">{formatMoney(facts.overdue, contract.currency)}</span>
              </Badge>
            ) : (
              formatMoney(0, contract.currency)
            )
          }
        />
        <Mini label="К оплате" value={formatMoney(facts.nextAmount, contract.currency)} hint={facts.nextDate ? formatDate(facts.nextDate) : undefined} />
        <Mini label="Остаток" value={formatMoney(facts.remaining, contract.currency)} />
      </dl>
      {schedule.length ? (
        <div className="overflow-x-auto border border-line" style={{ borderRadius: 2 }}>
          <table className="w-full min-w-[430px] text-left text-[13px]">
            <thead>
              <tr className="bg-subtle text-[12px] font-medium text-secondary">
                <th className="px-2 py-1.5 font-medium">№</th>
                <th className="px-2 py-1.5 font-medium">Дата</th>
                <th className="num px-2 py-1.5 text-right font-medium">План</th>
                <th className="num px-2 py-1.5 text-right font-medium">Оплачено</th>
                <th className="px-2 py-1.5 font-medium">Статус</th>
              </tr>
            </thead>
            <tbody>
              {schedule.map((item) => {
                const status = scheduleStatus(item, state.today);
                return (
                  <tr key={item.id} className="border-t border-line">
                    <td className="num whitespace-nowrap px-2 py-1.5">{item.installmentNumber}</td>
                    <td className="num whitespace-nowrap px-2 py-1.5">{formatDate(item.dueDate)}</td>
                    <td className="num whitespace-nowrap px-2 py-1.5 text-right">{formatMoney(item.plannedAmount, contract.currency)}</td>
                    <td className="num whitespace-nowrap px-2 py-1.5 text-right">{formatMoney(item.paidAmount, contract.currency)}</td>
                    <td className="whitespace-nowrap px-2 py-1.5">
                      <Badge tone={SCHEDULE_TONE[status]}>{SCHEDULE_LABEL[status]}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-[13px] text-secondary">График не сформирован</p>
      )}
      {contract.status === "active" ? (
        can.create ? (
          <form className="grid grid-cols-2 gap-2 border-t border-line pt-3" onSubmit={submit}>
          <NumberField label="Сумма" value={amount} onChange={(event) => setAmount(event.target.value)} />
          <TextField label="Дата" type="date" value={paidAt} onChange={(event) => setPaidAt(event.target.value)} />
          <SelectField label="Касса" value={accountId || defaultAccountId} onChange={(event) => setAccountId(event.target.value)}>
            {cashAccounts.length !== 1 ? <option value="">Выберите кассу</option> : null}
            {cashAccounts.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </SelectField>
          <TextField label="Назначение" value={purpose} onChange={(event) => setPurpose(event.target.value)} />
          {error ? (
            <p className="col-span-2 border border-bad bg-bad-bg px-2 py-1.5 text-[13px] text-bad-ink" style={{ borderRadius: 2 }} role="alert">
              {error}
            </p>
          ) : null}
          <div className="col-span-2 flex justify-end">
            <Button variant="primary" type="submit" disabled={saving}>
              {saving ? "Провожу…" : "Провести платёж"}
            </Button>
          </div>
          </form>
        ) : (
          <p className="text-[13px] text-secondary">Нет прав на приём платежей. Права выдаёт директор в разделе «Пользователи и роли».</p>
        )
      ) : (
        <p className="text-[13px] text-secondary">{contract.status === "completed" ? "Договор закрыт." : "Договор расторгнут."}</p>
      )}
    </div>
  );
}

function Mini({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div>
      <div className="text-[11px] text-secondary">{label}</div>
      <div className="num text-[13px] text-ink">{value}</div>
      {hint ? <div className="num text-[11px] text-muted">{hint}</div> : null}
    </div>
  );
}
