"use client";

import { useState, type FormEvent } from "react";
import { addMonths, blockById, formatArea, formatMoney, round2, sub2, unitTotal, type Contract } from "@wedom/shared";
import { Alert, Button, NumberField, SelectField, TextArea, TextField, focusFirstInvalid } from "@wedom/ui";
import { useAppState, useActions } from "@/lib/app-state";
import { useCan } from "@/lib/permissions";
import { unitRoomsLabel } from "@/features/sales/labels";

type Field = "unitId" | "count" | "firstDue" | "reason";

/**
 * Переоформление: the buyer of a live contract moves to another free unit. The old contract closes and its unit
 * returns to sale; everything paid so far is credited to a new contract on the chosen unit, and only the rest of the
 * new price is split into installments. The money stays where it was received: no cash order is written.
 */
export function ContractReissue({ contract, paid, onDone }: { contract: Contract; paid: number; onDone?: (newContractId: string) => void }) {
  const state = useAppState();
  const actions = useActions();
  const can = useCan("contracts");
  const currentUnit = state.units.find((unit) => unit.id === contract.unitId);
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState(currentUnit?.projectId ?? "");
  const [unitId, setUnitId] = useState("");
  const [count, setCount] = useState("12");
  const [firstDue, setFirstDue] = useState(addMonths(state.today, 1));
  const [reason, setReason] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  if (!can.liquidate || !can.create || contract.status === "terminated") return null;

  const clear = (key: Field) => setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  const currency = contract.currency;
  // Free units in the contract's currency: a reserved one is somebody's booking, the server would still accept it,
  // but the manager should take that decision on the chess board, not here.
  const candidates = state.units
    .filter((unit) => unit.id !== contract.unitId && unit.status === "available" && unit.currency === currency)
    .filter((unit) => !projectId || unit.projectId === projectId)
    .sort((a, b) => {
      const blockA = blockById(state, a.blockId)?.name ?? "";
      const blockB = blockById(state, b.blockId)?.name ?? "";
      return blockA.localeCompare(blockB, "ru") || a.floor - b.floor || a.unitNumber.localeCompare(b.unitNumber, "ru", { numeric: true });
    });
  const projects = state.projects.filter((project) =>
    state.units.some((unit) => unit.projectId === project.id && unit.id !== contract.unitId && unit.status === "available" && unit.currency === currency),
  );
  const target = state.units.find((unit) => unit.id === unitId);
  const price = target ? unitTotal(target) : 0;
  const tooCheap = Boolean(target) && paid > price + 0.001;
  const rest = target ? Math.max(0, round2(sub2(price, paid))) : 0;
  const settled = Boolean(target) && !tooCheap && rest <= 0.001;

  function close() {
    setOpen(false);
    setUnitId("");
    setReason("");
    setFieldErrors({});
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const installmentCount = Number(count);
    const found: Partial<Record<Field, string>> = {};
    if (!unitId) found.unitId = "Выберите новое помещение";
    else if (tooCheap) found.unitId = `Оплачено ${formatMoney(paid, currency)} — больше цены этого помещения`;
    if (!settled) {
      if (count.trim() === "" || !Number.isInteger(installmentCount) || installmentCount < 1) found.count = "Число платежей — целое, от 1";
      if (!firstDue) found.firstDue = "Укажите дату первого платежа";
    }
    if (!reason.trim()) found.reason = "Укажите причину переоформления";
    setFieldErrors(found);
    if (Object.keys(found).length > 0) {
      setError("");
      focusFirstInvalid(form);
      return;
    }
    setPending(true);
    const result = await actions.reissueContract(contract.id, {
      unitId,
      installmentCount: settled ? 0 : installmentCount,
      firstDue: firstDue || state.today,
      reason: reason.trim(),
    });
    setPending(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    close();
    onDone?.(result.id);
  }

  if (!open) {
    return (
      <div className="border-t border-line pt-3">
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Переоформить на другое помещение
        </Button>
      </div>
    );
  }

  return (
    <form className="grid grid-cols-2 gap-2 border-t border-line pt-3" onSubmit={submit}>
      <div className="col-span-2">
        <p className="text-[13px] font-medium text-ink">Переоформление</p>
        <p className="mt-1 text-[12px] leading-4 text-secondary">
          Договор {contract.number} закроется, его помещение вернётся в продажу. Всё оплаченное — {formatMoney(paid, currency)} — зачтётся
          в новый договор на выбранное помещение, в рассрочку уйдёт только остаток. Касса не меняется. Действие необратимо.
        </p>
      </div>
      <SelectField
        className="col-span-2"
        label="Объект"
        value={projectId}
        onChange={(event) => {
          setProjectId(event.target.value);
          setUnitId("");
        }}
      >
        <option value="">Все объекты</option>
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </SelectField>
      <SelectField
        className="col-span-2"
        label="Новое помещение"
        value={unitId}
        error={fieldErrors.unitId}
        onChange={(event) => {
          setUnitId(event.target.value);
          clear("unitId");
          setError("");
        }}
      >
        <option value="">{candidates.length ? "Выберите помещение" : `Нет свободных помещений в ${currency}`}</option>
        {candidates.map((unit) => (
          <option key={unit.id} value={unit.id}>
            {blockById(state, unit.blockId)?.name ?? "—"} · эт. {unit.floor} · № {unit.unitNumber} · {unitRoomsLabel(unit)} · {formatArea(unit.areaSqm)} ·{" "}
            {formatMoney(unitTotal(unit), unit.currency)}
          </option>
        ))}
      </SelectField>
      {target ? (
        <dl className="col-span-2 grid grid-cols-3 gap-x-3 rounded-card bg-subtle px-3 py-2">
          <Sum label="Цена помещения" value={formatMoney(price, currency)} />
          <Sum label="Зачтено" value={formatMoney(Math.min(paid, price), currency)} />
          <Sum label="Остаток" value={tooCheap ? "—" : formatMoney(rest, currency)} />
        </dl>
      ) : null}
      {settled ? (
        <p className="col-span-2 text-[12px] text-secondary">Оплаченного хватает на всё помещение: договор сразу будет закрыт.</p>
      ) : (
        <>
          <NumberField
            label="Число платежей на остаток"
            value={count}
            min={1}
            error={fieldErrors.count}
            onChange={(event) => {
              setCount(event.target.value);
              clear("count");
            }}
          />
          <TextField
            label="Первый платёж"
            type="date"
            value={firstDue}
            error={fieldErrors.firstDue}
            onChange={(event) => {
              setFirstDue(event.target.value);
              clear("firstDue");
            }}
          />
        </>
      )}
      <TextArea
        className="col-span-2"
        rows={2}
        label="Причина переоформления"
        value={reason}
        error={fieldErrors.reason}
        onChange={(event) => {
          setReason(event.target.value);
          clear("reason");
        }}
      />
      {error ? <Alert className="col-span-2">{error}</Alert> : null}
      <div className="col-span-2 flex flex-wrap justify-end gap-2">
        <Button onClick={close}>Отмена</Button>
        <Button variant="primary" type="submit" disabled={pending || tooCheap}>
          {pending ? "Переоформляю…" : "Переоформить"}
        </Button>
      </div>
    </form>
  );
}

function Sum({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[12px] text-secondary">{label}</dt>
      <dd className="num text-[13px] text-ink">{value}</dd>
    </div>
  );
}
