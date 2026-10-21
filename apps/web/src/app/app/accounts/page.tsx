"use client";

import { useMemo, useState } from "react";
import { employeeById, formatMoney, sum2, type Account, type AccountType, type Currency } from "@wedom/shared";
import { Button, DataTable, KpiGrid, Modal, PageHeader, SelectField, TextField, type DataColumn } from "@wedom/ui";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { Money } from "@/features/finance/display";

const TYPE_LABEL: Record<AccountType, string> = {
  cash: "Касса",
  safe: "Сейф",
  bank: "Расчётный счёт",
  acquiring: "Эквайринг",
};

export default function AccountsPage() {
  const state = useDemo();
  const can = useCan("accounts");
  const [open, setOpen] = useState(false);

  const columns = useMemo<DataColumn<Account>[]>(
    () => [
      {
        id: "name",
        header: "Название",
        sortValue: (row) => row.name,
        footer: () => "Итого",
        cell: (row) => row.name,
      },
      {
        id: "type",
        header: "Тип",
        width: "160px",
        sortValue: (row) => TYPE_LABEL[row.type],
        cell: (row) => TYPE_LABEL[row.type],
      },
      {
        id: "currency",
        header: "Валюта",
        numeric: true,
        width: "88px",
        sortValue: (row) => row.currency,
        cell: (row) => row.currency,
      },
      {
        id: "balance",
        header: "Остаток",
        numeric: true,
        sortValue: (row) => row.balance,
        footer: (rows) => {
          const usd = sum2(rows.filter((row) => row.currency === "USD").map((row) => row.balance));
          const tjs = sum2(rows.filter((row) => row.currency === "TJS").map((row) => row.balance));
          return `${formatMoney(usd, "USD")} · ${formatMoney(tjs, "TJS")}`;
        },
        cell: (row) => <Money value={row.balance} currency={row.currency} />,
      },
      {
        id: "cashiers",
        header: "Кассиры",
        cell: (row) => {
          const names = row.cashierIds.map((id) => employeeById(state, id)?.fullName).filter((name): name is string => Boolean(name));
          return names.length ? names.join(", ") : "—";
        },
      },
    ],
    [state],
  );

  const usd = sum2(state.accounts.filter((row) => row.currency === "USD").map((row) => row.balance));
  const tjs = sum2(state.accounts.filter((row) => row.currency === "TJS").map((row) => row.balance));

  return (
    <>
      <PageHeader
        title="Счета"
        description="Кассы, сейф, расчётные счета и эквайринг."
        actions={
          can.create ? (
            <Button variant="primary" onClick={() => setOpen(true)}>
              + Счёт
            </Button>
          ) : null
        }
      />
      <KpiGrid
        items={[
          { label: "Счетов", value: String(state.accounts.length) },
          { label: "Остаток USD", value: formatMoney(usd, "USD") },
          { label: "Остаток TJS", value: formatMoney(tjs, "TJS") },
        ]}
      />
      <DataTable exportName={can.export ? "accounts" : undefined} rows={state.accounts} columns={columns} getRowId={(row) => row.id} empty="Нет счетов" />
      {open ? <AccountModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function AccountModal({ onClose }: { onClose: () => void }) {
  const actions = useDemoActions();
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("cash");
  const [currency, setCurrency] = useState<Currency>("TJS");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (saving) return;
    if (!name.trim()) {
      setError("Укажите название счёта.");
      return;
    }
    setSaving(true);
    const result = await actions.addAccount({ name: name.trim(), type, currency });
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    onClose();
  }

  return (
    <Modal
      open
      title="Новый счёт"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" disabled={saving} onClick={submit}>
            {saving ? "Сохраняю…" : "Сохранить"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <TextField label="Название" value={name} onChange={(event) => setName(event.target.value)} autoFocus />
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField label="Тип" value={type} onChange={(event) => setType(event.target.value as AccountType)}>
            {(Object.keys(TYPE_LABEL) as AccountType[]).map((id) => (
              <option key={id} value={id}>
                {TYPE_LABEL[id]}
              </option>
            ))}
          </SelectField>
          <SelectField label="Валюта" value={currency} onChange={(event) => setCurrency(event.target.value as Currency)}>
            <option value="TJS">TJS</option>
            <option value="USD">USD</option>
          </SelectField>
        </div>
        {error ? <p className="text-[12px] text-bad-ink" role="alert">{error}</p> : null}
      </div>
    </Modal>
  );
}
