"use client";

import { useState, type FormEvent } from "react";
import { telHref, textMatches, type Counterparty } from "@wedom/shared";
import { Button, DataTable, KpiGrid, Modal, PageHeader, TextField, type DataColumn } from "@wedom/ui";
import { useCan } from "@/lib/permissions";
import { useFindTerm } from "@/lib/find-param";
import { useDemo, useDemoActions } from "@/lib/use-demo";

type CounterpartyRow = Counterparty & { n: number };

const COLUMNS: DataColumn<CounterpartyRow>[] = [
  {
    id: "n",
    header: "№",
    numeric: true,
    width: "64px",
    sortValue: (row) => row.n,
    cell: (row) => row.n,
  },
  {
    id: "name",
    header: "Название",
    sortValue: (row) => row.name,
    cell: (row) => row.name,
  },
  {
    id: "inn",
    header: "ИНН",
    numeric: true,
    width: "120px",
    sortValue: (row) => row.inn,
    cell: (row) => row.inn,
  },
  {
    id: "contact",
    header: "Контакт",
    sortValue: (row) => row.contact,
    cell: (row) => row.contact,
  },
  {
    id: "phone",
    header: "Телефон",
    numeric: true,
    width: "168px",
    sortValue: (row) => row.phone,
    cell: (row) => (
      <a href={telHref(row.phone)} className="num whitespace-nowrap text-navy">
        {row.phone}
      </a>
    ),
  },
  {
    id: "specialty",
    header: "Специализация",
    sortValue: (row) => row.specialty,
    cell: (row) => row.specialty,
  },
];

export default function CounterpartiesPage() {
  const state = useDemo();
  const can = useCan("counterparties");
  const findTerm = useFindTerm();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Counterparty | null>(null);
  const rows = state.counterparties.map((row, index) => ({ ...row, n: index + 1 }));

  return (
    <>
      <PageHeader
        title="Контрагенты"
        description="Поставщики и подрядчики. Клик по строке открывает карточку для правки."
        actions={
          can.create ? (
            <Button variant="primary" onClick={() => setCreating(true)}>
              + Контрагент
            </Button>
          ) : null
        }
      />
      <KpiGrid items={[{ label: "Контрагенты", value: String(rows.length) }]} />
      <DataTable
        exportName={can.export ? "counterparties" : undefined}
        initialQuery={findTerm}
        rowMatches={textMatches}
        rows={rows}
        columns={COLUMNS}
        getRowId={(row) => row.id}
        empty="Нет контрагентов"
        onRowClick={can.edit ? (row) => setEditing(state.counterparties.find((item) => item.id === row.id) ?? null) : undefined}
      />
      <CounterpartyModal
        key={editing?.id ?? (creating ? "new" : "closed")}
        open={creating || Boolean(editing)}
        counterparty={editing}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
      />
    </>
  );
}

function CounterpartyModal({
  open,
  counterparty,
  onClose,
}: {
  open: boolean;
  counterparty: Counterparty | null;
  onClose: () => void;
}) {
  const actions = useDemoActions();
  const can = useCan("counterparties");
  const [name, setName] = useState(counterparty?.name ?? "");
  const [inn, setInn] = useState(counterparty?.inn ?? "");
  const [contact, setContact] = useState(counterparty?.contact ?? "");
  const [phone, setPhone] = useState(counterparty?.phone ?? "");
  const [specialty, setSpecialty] = useState(counterparty?.specialty ?? "");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  function close() {
    setError("");
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving || deleting) return;
    if (!name.trim()) {
      setError("Укажите название.");
      return;
    }
    setSaving(true);
    const input = {
      name: name.trim(),
      inn: inn.trim(),
      contact: contact.trim(),
      phone: phone.trim(),
      specialty: specialty.trim(),
    };
    const result = counterparty ? await actions.updateCounterparty(counterparty.id, input) : await actions.addCounterparty(input);
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    onClose();
  }

  async function remove() {
    if (!counterparty) return;
    setDeleting(true);
    const result = await actions.deleteCounterparty(counterparty.id);
    setDeleting(false);
    if (!result.ok) {
      setConfirmDelete(false);
      setError(result.reason);
      return;
    }
    onClose();
  }

  return (
    <Modal
      open={open}
      title={counterparty ? "Карточка контрагента" : "Новый контрагент"}
      onClose={close}
      footer={
        counterparty && can.edit && confirmDelete ? (
          <>
            <span className="mr-auto text-[12px] text-bad-ink">Карточка будет удалена без возможности восстановления.</span>
            <Button onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="danger" onClick={remove} disabled={deleting}>
              {deleting ? "Удаляю…" : "Удалить безвозвратно"}
            </Button>
          </>
        ) : (
          <>
            {counterparty && can.edit ? (
              <span className="mr-auto">
                <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={saving || deleting}>
                  Удалить контрагента
                </Button>
              </span>
            ) : null}
            <Button onClick={close}>Отмена</Button>
            <Button variant="primary" type="submit" form="counterparty-form" disabled={saving || deleting}>
              {saving ? "Сохраняю…" : "Сохранить"}
            </Button>
          </>
        )
      }
    >
      <form id="counterparty-form" className="grid gap-3" onSubmit={submit}>
        <TextField label="Название" value={name} onChange={(event) => setName(event.target.value)} autoFocus />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="ИНН" className="num" value={inn} onChange={(event) => setInn(event.target.value)} />
          <TextField label="Телефон" className="num" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+992" />
        </div>
        <TextField label="Контактное лицо" value={contact} onChange={(event) => setContact(event.target.value)} />
        <TextField label="Специализация" value={specialty} onChange={(event) => setSpecialty(event.target.value)} />
        <p className="text-[12px] leading-5 text-secondary">
          Удалить контрагента можно, пока на него нет накладных и платежей — иначе история закупок сохраняется.
        </p>
        {error ? (
          <p className="border border-bad bg-bad-bg px-2 py-1.5 text-[13px] text-bad-ink" style={{ borderRadius: 2 }} role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
