"use client";

import { useState } from "react";
import { telHref, type Counterparty } from "@wedom/shared";
import { Button, DataTable, KpiGrid, Modal, PageHeader, TextField, type DataColumn } from "@wedom/ui";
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
  const [open, setOpen] = useState(false);
  const rows = state.counterparties.map((row, index) => ({ ...row, n: index + 1 }));

  return (
    <>
      <PageHeader
        title="Контрагенты"
        description="Поставщики и подрядчики."
        actions={
          <Button variant="primary" onClick={() => setOpen(true)}>
            + Контрагент
          </Button>
        }
      />
      <KpiGrid items={[{ label: "Контрагенты", value: String(rows.length) }]} />
      <DataTable exportName="counterparties" rows={rows} columns={COLUMNS} getRowId={(row) => row.id} empty="Нет контрагентов" />
      {open ? <CounterpartyModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function CounterpartyModal({ onClose }: { onClose: () => void }) {
  const actions = useDemoActions();
  const [name, setName] = useState("");
  const [inn, setInn] = useState("");
  const [contact, setContact] = useState("");
  const [phone, setPhone] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [error, setError] = useState("");

  function submit() {
    if (!name.trim()) {
      setError("Укажите название.");
      return;
    }
    actions.addCounterparty({
      name: name.trim(),
      inn: inn.trim(),
      contact: contact.trim(),
      phone: phone.trim(),
      specialty: specialty.trim(),
    });
    onClose();
  }

  return (
    <Modal
      open
      title="Новый контрагент"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" onClick={submit}>
            Сохранить
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <TextField label="Название" value={name} onChange={(event) => setName(event.target.value)} autoFocus />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="ИНН" className="num" value={inn} onChange={(event) => setInn(event.target.value)} />
          <TextField label="Телефон" className="num" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+992" />
        </div>
        <TextField label="Контактное лицо" value={contact} onChange={(event) => setContact(event.target.value)} />
        <TextField label="Специализация" value={specialty} onChange={(event) => setSpecialty(event.target.value)} />
        {error ? <p className="text-[12px] text-[#7F1D1D]">{error}</p> : null}
      </div>
    </Modal>
  );
}
