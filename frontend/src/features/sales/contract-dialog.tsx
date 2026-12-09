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
import { Alert, Badge, Button, Modal, NumberField, SelectField, TextArea, TextField, focusFirstInvalid } from "@wedom/ui";
import { useAppState, useActions } from "@/lib/app-state";
import { useCan } from "@/lib/permissions";
import { ContractRefund } from "@/features/sales/contract-refund";
import { ContractReissue } from "@/features/sales/contract-reissue";
import { CATEGORY_LABEL, CONTRACT_LABEL, SCHEDULE_LABEL, SCHEDULE_TONE } from "@/features/sales/labels";
import { PhoneActions } from "@/features/sales/phone-actions";

export function ContractDialog({
  contractId,
  onClose,
  onPrint,
  onNote,
}: {
  contractId: string | null;
  onClose: () => void;
  onPrint?: (contractId: string) => void;
  onNote?: (contractId: string) => void;
}) {
  const state = useAppState();
  // Переоформление links the old and the new contract: following a link swaps the dialog to the other one until the
  // parent opens a different contract.
  const [jump, setJump] = useState<{ from: string | null; to: string } | null>(null);
  const shownId = jump && jump.from === contractId ? jump.to : contractId;
  const contract = state.contracts.find((item) => item.id === shownId);
  const open = (id: string) => setJump({ from: contractId, to: id });
  return (
    <Modal open={Boolean(contract)} title={contract ? `Договор ${contract.number}` : "Договор"} onClose={onClose}>
      {contract ? <ContractBody key={contract.id} contractId={contract.id} onPrint={onPrint} onNote={onNote} onOpen={open} /> : null}
    </Modal>
  );
}

function ContractBody({
  contractId,
  onPrint,
  onNote,
  onOpen,
}: {
  contractId: string;
  onPrint?: (contractId: string) => void;
  onNote?: (contractId: string) => void;
  onOpen?: (contractId: string) => void;
}) {
  const state = useAppState();
  const actions = useActions();
  const can = useCan("income");
  const canContract = useCan("contracts");
  const canTasks = useCan("today");
  const contract = state.contracts.find((item) => item.id === contractId);
  const [amount, setAmount] = useState("");
  const [paidAt, setPaidAt] = useState(state.today);
  const [purpose, setPurpose] = useState("Рассрочка");
  const [accountId, setAccountId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ amount?: string; paidAt?: string }>({});
  const [terminateOpen, setTerminateOpen] = useState(false);
  const [terminateReason, setTerminateReason] = useState("");
  const [terminateError, setTerminateError] = useState("");
  const [terminating, setTerminating] = useState(false);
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
  const successor = contract.reissuedToId ? state.contracts.find((item) => item.id === contract.reissuedToId) : undefined;
  const predecessor = contract.reissuedFromId ? state.contracts.find((item) => item.id === contract.reissuedFromId) : undefined;
  const contractTone = contract.reissuedToId
    ? "neutral"
    : contract.status === "terminated" || facts.overdue > 0
      ? "overdue"
      : contract.status === "completed"
        ? "sold"
        : "installment";
  const contractStatus = contract.reissuedToId
    ? CONTRACT_LABEL.reissued
    : contract.status === "terminated" ? CONTRACT_LABEL.terminated : contract.status === "completed" ? CONTRACT_LABEL.completed : facts.overdue > 0 ? "Просрочен" : CONTRACT_LABEL.active;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const value = Number(amount.trim().replace(/\s/g, "").replace(",", "."));
    // Платёж лежит посреди длинного окна договора: ошибка встаёт у поля, плашка в конце формы могла быть вне экрана.
    const found: typeof fieldErrors = {};
    if (amount.trim() === "") found.amount = "Укажите сумму";
    else if (!Number.isFinite(value) || value <= 0) found.amount = "Сумма — число больше нуля";
    if (!paidAt) found.paidAt = "Укажите дату платежа";
    setFieldErrors(found);
    if (found.amount || found.paidAt) {
      setError("");
      focusFirstInvalid(form);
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

  async function terminate() {
    const text = terminateReason.trim();
    if (!text) {
      setTerminateError("Укажите причину расторжения");
      return;
    }
    setTerminating(true);
    const result = await actions.terminateContract(contractId, text);
    setTerminating(false);
    if (!result.ok) {
      setTerminateError(result.reason);
      return;
    }
    setTerminateOpen(false);
    setTerminateReason("");
    setTerminateError("");
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={contractTone}>{contractStatus}</Badge>
          <span className="text-[12px] text-secondary">{currency}</span>
        </div>
        <p className="mt-1 text-[13px] text-ink">{client?.fullName ?? "—"}</p>
        <div className="mt-1">
          <PhoneActions phone={client?.phone ?? ""} wrap />
        </div>
        <p className="mt-2 text-[12px] text-secondary">
          {project?.name ?? "—"} · {block?.name ?? "—"} · подъезд <span className="num">{unit?.entrance ?? "—"}</span> · этаж{" "}
          <span className="num">{unit?.floor ?? "—"}</span> · {unit ? CATEGORY_LABEL[unit.category] : "—"} · №{" "}
          <span className="num">{unit?.unitNumber ?? "—"}</span>
        </p>
        <p className="mt-1 text-[12px] text-secondary">
          Менеджер: {manager?.fullName ?? "—"} · от <span className="num">{formatDate(contract.signedDate)}</span>
        </p>
        {successor ? <ReissueLink text="Переоформлен на договор" contractId={successor.id} onOpen={onOpen} /> : null}
        {predecessor ? <ReissueLink text="Переоформлен с договора" contractId={predecessor.id} onOpen={onOpen} /> : null}
      </div>
      {onPrint || onNote ? (
        <div className="flex flex-wrap gap-2">
          {canTasks.create && onNote ? (
            <Button variant="secondary" className="h-9" onClick={() => onNote(contract.id)}>
              Создать заметку
            </Button>
          ) : null}
          {canContract.export && onPrint ? (
            <Button variant="secondary" className="h-9" onClick={() => onPrint(contract.id)}>
              Печать
            </Button>
          ) : null}
        </div>
      ) : null}
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
        <Mini label="Сумма договора" value={formatMoney(contract.totalAmount, currency)} />
        <Mini label="Первый взнос" value={formatMoney(contract.downPayment, currency)} />
        <Mini
          label="Выплачено"
          value={formatMoney(facts.paid, currency)}
          hint={`${facts.paidPercent.toLocaleString("ru-RU", { maximumFractionDigits: 1 })}%`}
        />
        <Mini label="Остаток" value={formatMoney(facts.remaining, currency)} />
        <Mini label="К оплате" value={formatMoney(facts.nextAmount, currency)} hint={facts.nextDate ? formatDate(facts.nextDate) : undefined} />
        <Mini
          label="Долг"
          value={
            facts.overdue > 0 ? (
              <Badge tone="overdue">
                <span className="num">{formatMoney(facts.overdue, currency)}</span>
              </Badge>
            ) : (
              formatMoney(0, currency)
            )
          }
        />
        <Mini label="Должно быть оплачено" value={formatMoney(facts.shouldHavePaid, currency)} />
        <Mini label="Отклонение" value={formatMoney(facts.deviation, currency)} />
        <Mini label="Просрочка" value={facts.daysOverdue > 0 ? `${facts.daysOverdue} дн.` : "нет"} />
      </dl>
      {schedule.length ? (
        <div className="overflow-x-auto border border-line" style={{ borderRadius: "var(--r-ctl)" }}>
          <table aria-label="График платежей" className="w-full min-w-[430px] text-left text-[13px]">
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
          <NumberField label="Сумма" value={amount} error={fieldErrors.amount} onChange={(event) => { setAmount(event.target.value); setFieldErrors((prev) => (prev.amount ? { ...prev, amount: undefined } : prev)); }} />
          <TextField label="Дата" type="date" value={paidAt} error={fieldErrors.paidAt} onChange={(event) => { setPaidAt(event.target.value); setFieldErrors((prev) => (prev.paidAt ? { ...prev, paidAt: undefined } : prev)); }} />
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
            <Alert className="col-span-2">
              {error}
            </Alert>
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
        <p className="text-[13px] text-secondary">
          {contract.status === "completed" ? "Договор закрыт." : contract.reissuedToId ? "Договор переоформлен: платежи перенесены в новый договор." : "Договор расторгнут."}
        </p>
      )}
      <ContractReissue contract={contract} paid={facts.paid} onDone={onOpen} />
      {contract.status === "terminated" && !contract.reissuedToId ? <ContractRefund contract={contract} paid={facts.paid} clientName={client?.fullName ?? ""} /> : null}
      {contract.status === "active" && canContract.liquidate ? (
        <div className="border-t border-line pt-3">
          {terminateOpen ? (
            <div className="flex flex-col gap-2">
              <p className="text-[12px] leading-4 text-secondary">
                Платежи по договору останутся в истории, помещение вернётся в продажу. Деньги покупателю возвращают после
                расторжения: «Оформить возврат» в этом окне. Действие необратимо.
              </p>
              <TextArea
                rows={2}
                label="Причина расторжения"
                value={terminateReason}
                onChange={(event) => {
                  setTerminateReason(event.target.value);
                  setTerminateError("");
                }}
              />
              {terminateError ? (
                <Alert>
                  {terminateError}
                </Alert>
              ) : null}
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  onClick={() => {
                    setTerminateOpen(false);
                    setTerminateReason("");
                    setTerminateError("");
                  }}
                >
                  Отмена
                </Button>
                <Button variant="danger" onClick={terminate} disabled={terminating}>
                  {terminating ? "Расторгаю…" : "Расторгнуть договор"}
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="danger" onClick={() => setTerminateOpen(true)}>
              Расторгнуть договор
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}

function ReissueLink({ text, contractId, onOpen }: { text: string; contractId: string; onOpen?: (contractId: string) => void }) {
  const state = useAppState();
  const other = state.contracts.find((item) => item.id === contractId);
  const unit = unitById(state, other?.unitId);
  if (!other) return null;
  const label = `${other.number}${unit ? `, помещение № ${unit.unitNumber}` : ""}`;
  return (
    <p className="mt-1 text-[12px] text-secondary">
      {text}{" "}
      {onOpen ? (
        <button type="button" className="num text-ink underline underline-offset-2" onClick={() => onOpen(other.id)}>
          {label}
        </button>
      ) : (
        <span className="num text-ink">{label}</span>
      )}
    </p>
  );
}

function Mini({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div>
      <div className="text-[12px] text-secondary">{label}</div>
      <div className="num text-[13px] text-ink">{value}</div>
      {hint ? <div className="num text-[12px] text-muted">{hint}</div> : null}
    </div>
  );
}
