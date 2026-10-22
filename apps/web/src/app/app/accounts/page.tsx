"use client";

import { useMemo, useState, type FormEvent } from "react";
import { employeeById, formatMoney, sum2, type Account, type AccountType, type Currency } from "@wedom/shared";
import { Button, DataTable, KpiGrid, Modal, PageHeader, SelectField, TextField, type DataColumn } from "@wedom/ui";
import { apiDelete, apiPatch, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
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
  const live = useDataMode() === "live";
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);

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
        description={live && can.edit ? "Кассы, сейф, расчётные счета и эквайринг. Клик по строке открывает счёт для правки." : "Кассы, сейф, расчётные счета и эквайринг."}
        actions={
          can.create ? (
            <Button variant="primary" onClick={() => setCreating(true)}>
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
      <DataTable
        exportName={can.export ? "accounts" : undefined}
        rows={state.accounts}
        columns={columns}
        getRowId={(row) => row.id}
        empty="Нет счетов"
        onRowClick={live && can.edit ? (row) => setEditing(row) : undefined}
      />
      {creating || editing ? (
        <AccountModal
          key={editing?.id ?? "new"}
          account={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
        />
      ) : null}
    </>
  );
}

function AccountModal({ account, onClose }: { account: Account | null; onClose: () => void }) {
  const actions = useDemoActions();
  const [name, setName] = useState(account?.name ?? "");
  const [type, setType] = useState<AccountType>(account?.type ?? "cash");
  const [currency, setCurrency] = useState<Currency>(account?.currency ?? "TJS");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  function close() {
    setError("");
    onClose();
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (saving || deleting) return;
    if (!name.trim()) {
      setError("Укажите название счёта.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (account) {
        await apiPatch(`/cash/accounts/${encodeURIComponent(account.id)}`, { name: name.trim(), type, currency });
        await refreshDomains(["cash"]);
      } else {
        const result = await actions.addAccount({ name: name.trim(), type, currency });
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
    if (!account) return;
    setDeleting(true);
    setError("");
    try {
      await apiDelete(`/cash/accounts/${encodeURIComponent(account.id)}`);
      await refreshDomains(["cash"]);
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
      title={account ? "Счёт" : "Новый счёт"}
      onClose={close}
      footer={
        account && confirmDelete ? (
          <>
            <span className="mr-auto text-[12px] text-bad-ink">Счёт будет удалён без возможности восстановления.</span>
            <Button onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="danger" onClick={remove} disabled={deleting}>
              {deleting ? "Удаляю…" : "Удалить безвозвратно"}
            </Button>
          </>
        ) : (
          <>
            {account ? (
              <span className="mr-auto">
                <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={saving}>
                  Удалить счёт
                </Button>
              </span>
            ) : null}
            <Button onClick={close} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="primary" type="submit" form="account-form" disabled={saving || deleting}>
              {saving ? "Сохраняю…" : "Сохранить"}
            </Button>
          </>
        )
      }
    >
      <form id="account-form" className="grid gap-3" onSubmit={submit}>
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
        {account ? (
          <p className="text-[12px] leading-5 text-secondary">
            Остаток: <span className="num">{formatMoney(account.balance, account.currency)}</span>. Валюту можно изменить только у счёта без
            операций и с нулевым остатком; удаление доступно при тех же условиях.
          </p>
        ) : null}
        {error ? <p className="text-[12px] text-bad-ink" role="alert">{error}</p> : null}
      </form>
    </Modal>
  );
}
