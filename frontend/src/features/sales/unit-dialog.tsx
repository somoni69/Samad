"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import {
  clientById,
  contractFacts,
  employeeById,
  formatArea,
  formatDate,
  formatMoney,
  projectById,
  blockById,
  unitById,
  unitTotal,
  type Unit,
} from "@wedom/shared";
import { Alert, Badge, Button, Modal, NumberField, SelectField, TextField, focusFirstInvalid } from "@wedom/ui";
import { run } from "@/lib/action-feedback";
import { useAppState, useActions } from "@/lib/app-state";
import { useCan } from "@/lib/permissions";
import { ContractReissue } from "@/features/sales/contract-reissue";
import { CATEGORY_LABEL, unitRoomsLabel } from "@/features/sales/labels";
import { PhoneActions } from "@/features/sales/phone-actions";
import { StatusTag } from "@/features/sales/status-tag";

export function UnitDialog({
  unitId,
  present,
  onClose,
}: {
  unitId: string | null;
  present: boolean;
  onClose: () => void;
}) {
  const state = useAppState();
  const unit = unitId ? unitById(state, unitId) : undefined;
  return (
    <Modal open={Boolean(unit)} title={unit ? `Помещение ${unit.unitNumber}` : "Помещение"} onClose={onClose}>
      {unit ? <UnitBody key={unit.id} unit={unit} present={present} /> : null}
    </Modal>
  );
}

function UnitBody({ unit, present }: { unit: Unit; present: boolean }) {
  const state = useAppState();
  const project = projectById(state, unit.projectId);
  const block = blockById(state, unit.blockId);
  const contract =
    state.contracts.find((item) => item.unitId === unit.id && item.status !== "terminated") ??
    state.contracts.find((item) => item.unitId === unit.id);
  const client = contract ? clientById(state, contract.clientId) : undefined;
  const manager = contract ? employeeById(state, contract.managerId) : undefined;
  const facts = contract ? contractFacts(state, contract, state.today) : null;
  const successor = contract?.reissuedToId ? state.contracts.find((item) => item.id === contract.reissuedToId) : undefined;
  const successorUnit = successor ? unitById(state, successor.unitId) : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 rounded-card bg-subtle p-4">
        <div className="min-w-0">
          <p className="text-[12px] text-secondary">
            {project?.name ?? "—"} · {block?.name ?? "—"}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <span className="num text-[22px] font-semibold leading-7 text-ink">№ {unit.unitNumber}</span>
            <span className="text-[13px] font-medium text-secondary"><StatusTag status={unit.status} /></span>
          </div>
          <p className="mt-1 text-[13px] text-secondary">
            {CATEGORY_LABEL[unit.category]} · {unitRoomsLabel(unit)} · <span className="num">{formatArea(unit.areaSqm)}</span>
          </p>
        </div>
        {present ? null : (
          <div className="text-right">
            <p className="num text-[22px] font-semibold leading-7 text-ink">{formatMoney(unitTotal(unit), unit.currency)}</p>
            <p className="num mt-1 text-[12px] text-secondary">{formatMoney(unit.pricePerSqm, unit.currency)} за м²</p>
          </div>
        )}
      </div>
      <dl className="grid grid-cols-3 gap-x-4">
        <Fact label="Подъезд" value={String(unit.entrance)} num />
        <Fact label="Этаж" value={String(unit.floor)} num />
        <Fact label="Валюта" value={unit.currency} />
      </dl>
      {!present && contract && facts ? (
        <div className="border border-line p-3" style={{ borderRadius: "var(--r-ctl)" }}>
          <div className="mb-2 text-[13px] font-medium text-ink">Договор</div>
          <p className="num text-[13px] text-ink">{contract.number}</p>
          <p className="mt-1 text-[13px] text-ink">{client?.fullName ?? "—"}</p>
          <div className="mt-1">
            <PhoneActions phone={client?.phone ?? ""} wrap />
          </div>
          <p className="mt-2 text-[12px] text-secondary">Менеджер: {manager?.fullName ?? "—"}</p>
          <dl className="mt-2 grid grid-cols-2 gap-x-4">
            <Fact label="Выплачено" value={formatMoney(facts.paid, contract.currency)} num />
            <Fact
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
              num={facts.overdue <= 0}
            />
            <Fact label="Остаток" value={formatMoney(facts.remaining, contract.currency)} num />
            <Fact label="Дата договора" value={formatDate(contract.signedDate)} num />
          </dl>
          {successor ? (
            <p className="mt-2 text-[12px] text-secondary">
              Переоформлен на договор <span className="num text-ink">{successor.number}</span>
              {successorUnit ? (
                <>
                  , помещение № <span className="num text-ink">{successorUnit.unitNumber}</span>
                </>
              ) : null}
            </p>
          ) : null}
          <ContractReissue contract={contract} paid={facts.paid} />
        </div>
      ) : null}
      {!present && (unit.status === "available" || unit.status === "reserved") ? <AvailableActions unit={unit} /> : null}
    </div>
  );
}

function AvailableActions({ unit }: { unit: Unit }) {
  const state = useAppState();
  const actions = useActions();
  const canBook = useCan("chess").edit;
  const canContract = useCan("contracts").create;
  const reserved = unit.status === "reserved";
  const reservedClient = unit.reservedClientId ? clientById(state, unit.reservedClientId) : undefined;
  const [clientId, setClientId] = useState(reservedClient?.id ?? "");
  const [until, setUntil] = useState(() => addDaysIso(state.today, 3));
  const [clientQuery, setClientQuery] = useState("");
  const sessionEmployee = state.employees.find((employee) => employee.id === state.users.find((user) => user.id === state.sessionUserId)?.employeeId);
  const [managerId, setManagerId] = useState(sessionEmployee?.id ?? state.employees.find((employee) => employee.status === "active")?.id ?? "");
  const [down, setDown] = useState("");
  const [count, setCount] = useState("12");
  const [firstDue, setFirstDue] = useState(state.today);
  const [accountId, setAccountId] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<"clientId" | "until" | "down" | "count" | "firstDue" | "accountId", string>>>({});
  const clearField = (key: keyof typeof fieldErrors) => setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  const [pending, setPending] = useState(false);
  const cashAccounts = state.accounts.filter((account) => account.type === "cash" && account.currency === unit.currency);
  const defaultAccountId = cashAccounts.length === 1 ? cashAccounts[0].id : "";
  const downValue = Number(down.trim().replace(/\s/g, "").replace(",", "."));

  const needle = clientQuery.trim().toLocaleLowerCase("ru");
  const clients = [...state.clients].sort((a, b) => a.fullName.localeCompare(b.fullName, "ru"));
  const visible = clients.filter((client) => {
    if (!needle) return true;
    return client.fullName.toLocaleLowerCase("ru").includes(needle) || client.phone.toLocaleLowerCase("ru").includes(needle);
  });
  if (clientId && !visible.some((client) => client.id === clientId)) {
    const selected = clients.find((client) => client.id === clientId);
    if (selected) visible.unshift(selected);
  }
  const managers = state.employees
    .filter((employee) => employee.status === "active")
    .sort((a, b) => {
      const rank = (department: string) => (department === "Продажи" ? 0 : 1);
      return rank(a.department) - rank(b.department) || a.fullName.localeCompare(b.fullName, "ru");
    });

  async function book() {
    const found: typeof fieldErrors = {};
    if (!clientId) found.clientId = "Выберите клиента, за которым бронь";
    if (!until || until < state.today) found.until = "Срок брони — сегодня или позже";
    setFieldErrors(found);
    if (Object.keys(found).length > 0) return;
    await run(actions.bookUnit(unit.id, { clientId, until }), setError);
  }

  async function release() {
    await run(actions.releaseUnit(unit.id), setError);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const amount = Number(down.trim().replace(/\s/g, "").replace(",", "."));
    const installmentCount = Number(count);
    const cashAccountId = amount > 0 ? accountId || defaultAccountId : undefined;
    // Окно помещения длинное (карточка, фото, форма): ошибка стоит у своего поля, а не плашкой внизу.
    const found: typeof fieldErrors = {};
    if (!clientId) found.clientId = "Выберите клиента";
    if (down.trim() === "") found.down = "Укажите взнос, 0 — если без него";
    else if (!Number.isFinite(amount) || amount < 0) found.down = "Взнос — число, ноль или больше";
    if (!Number.isFinite(installmentCount) || installmentCount < 0 || count.trim() === "") found.count = "Число платежей — ноль или больше";
    if (!firstDue) found.firstDue = "Укажите дату первого платежа";
    if (amount > 0 && cashAccounts.length > 0 && !cashAccountId) found.accountId = "Выберите кассу для взноса";
    setFieldErrors(found);
    if (Object.keys(found).length > 0 || !managerId) {
      setError(!managerId && Object.keys(found).length === 0 ? "Нет активного менеджера: добавьте сотрудника в справочнике." : "");
      if (Object.keys(found).length > 0) focusFirstInvalid(form);
      return;
    }
    if (amount > 0 && cashAccounts.length === 0) {
      setError(`Нет кассового счёта в ${unit.currency}. Добавьте его в справочнике «Счета».`);
      return;
    }
    setError("");
    setPending(true);
    const result = await actions.createContract({
      unitId: unit.id,
      clientId,
      managerId,
      downPayment: amount,
      installmentCount: Math.round(installmentCount),
      firstDue,
      accountId: cashAccountId,
    });
    if (!result.ok) {
      setPending(false);
      setError(result.reason);
    }
  }

  const clientPicker = (
    <>
      <TextField className="col-span-2" label="Поиск клиента" value={clientQuery} onChange={(event) => setClientQuery(event.target.value)} placeholder="ФИО или телефон" />
      <SelectField className="col-span-2" label="Клиент" value={clientId} error={fieldErrors.clientId} onChange={(event) => { setClientId(event.target.value); clearField("clientId"); }}>
        <option value="">Выберите клиента</option>
        {visible.map((client) => (
          <option key={client.id} value={client.id}>
            {client.fullName} · {client.phone}
          </option>
        ))}
      </SelectField>
    </>
  );

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      {reserved ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-ink">Бронь: {reservedClient?.fullName ?? "клиент не указан"}</p>
            <p className="text-[12px] text-secondary">
              {unit.reservedUntil ? <>до <span className="num">{formatDate(unit.reservedUntil)}</span></> : "срок не указан"}
              {reservedClient ? <> · <span className="num">{reservedClient.phone}</span></> : null}
            </p>
          </div>
          {canBook ? (
            <Button variant="secondary" onClick={release}>
              Снять бронь
            </Button>
          ) : null}
        </div>
      ) : (
        <p className="text-[13px] font-medium text-ink">Свободное помещение</p>
      )}
      {!canContract && canBook && !reserved ? (
        <div className="grid grid-cols-2 gap-2">
          {clientPicker}
        </div>
      ) : null}
      {canBook && !reserved ? (
        <div className="flex flex-wrap items-end gap-2">
          <TextField label="Бронь до" type="date" value={until} min={state.today} error={fieldErrors.until} onChange={(event) => { setUntil(event.target.value); clearField("until"); }} />
          <Button variant="secondary" onClick={book}>
            Забронировать
          </Button>
        </div>
      ) : null}
      {canContract ? (
        <form className="grid grid-cols-2 gap-2" onSubmit={submit}>
        {clientPicker}
        <NumberField label="Первоначальный взнос" value={down} error={fieldErrors.down} onChange={(event) => { setDown(event.target.value); clearField("down"); clearField("accountId"); }} />
        <NumberField label="Число платежей" value={count} error={fieldErrors.count} onChange={(event) => { setCount(event.target.value); clearField("count"); }} min={0} />
        <TextField label="Первый платёж" type="date" value={firstDue} error={fieldErrors.firstDue} onChange={(event) => { setFirstDue(event.target.value); clearField("firstDue"); }} />
        {downValue > 0 ? (
          <SelectField label="Касса для взноса" value={accountId || defaultAccountId} error={fieldErrors.accountId} onChange={(event) => { setAccountId(event.target.value); clearField("accountId"); }}>
            {cashAccounts.length !== 1 ? <option value="">Выберите кассу</option> : null}
            {cashAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </SelectField>
        ) : null}
        <SelectField label="Менеджер" value={managerId} onChange={(event) => setManagerId(event.target.value)}>
          {managers.map((employee) => (
            <option key={employee.id} value={employee.id}>
              {employee.fullName}
            </option>
          ))}
        </SelectField>
        {error ? (
          <Alert className="col-span-2">
            {error}
          </Alert>
        ) : null}
        <div className="col-span-2 flex justify-end">
          <Button variant="primary" type="submit" disabled={pending}>
            {pending ? "Оформляю…" : "Оформить договор"}
          </Button>
        </div>
      </form>
      ) : (
        <>
          {error ? <Alert>{error}</Alert> : null}
          <p className="text-[12px] text-secondary">Нет прав на оформление договора. Права выдаёт директор в разделе «Пользователи и роли».</p>
        </>
      )}
    </div>
  );
}

/** `YYYY-MM-DD` a number of days after another. */
function addDaysIso(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function Fact({ label, value, num = false }: { label: string; value: ReactNode; num?: boolean }) {
  return (
    <div className="border-b border-line py-1.5">
      <div className="text-[12px] text-secondary">{label}</div>
      <div className={num ? "num text-[13px] text-ink" : "text-[13px] text-ink"}>{value}</div>
    </div>
  );
}
