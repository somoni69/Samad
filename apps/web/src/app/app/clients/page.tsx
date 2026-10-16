"use client";

import { useMemo, useState, type FormEvent } from "react";
import { formatDate, type Client } from "@wedom/shared";
import { Button, DataTable, FilterBar, Modal, PageHeader, TextField, type DataColumn } from "@wedom/ui";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { PhoneActions } from "@/features/sales/phone-actions";

type ClientRow = Client & { n: number };

export default function ClientsPage() {
  const state = useDemo();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const needle = search.trim().toLocaleLowerCase("ru");
  const rows = useMemo<ClientRow[]>(() => {
    return state.clients
      .filter((client) => {
        if (!needle) return true;
        return [client.fullName, client.phone, client.passportSeries, client.inn, client.address, client.note, client.passportIssuedBy]
          .join(" ")
          .toLocaleLowerCase("ru")
          .includes(needle);
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, "ru"))
      .map((client, index) => ({ ...client, n: index + 1 }));
  }, [state.clients, needle]);

  const columns: DataColumn<ClientRow>[] = [
    { id: "n", header: "№", numeric: true, width: "56px", sortValue: (row) => row.n, cell: (row) => row.n },
    { id: "name", header: "ФИО", sortValue: (row) => row.fullName, cell: (row) => row.fullName },
    { id: "phone", header: "Телефон", sortValue: (row) => row.phone, cell: (row) => <PhoneActions phone={row.phone} /> },
    { id: "birth", header: "Дата рождения", numeric: true, sortValue: (row) => row.birthDate, cell: (row) => formatDate(row.birthDate) },
    { id: "passport", header: "Паспорт", sortValue: (row) => row.passportSeries, cell: (row) => row.passportSeries || "—" },
    {
      id: "issued",
      header: "Кем и когда выдан",
      sortValue: (row) => row.passportIssuedAt,
      cell: (row) => (
        <span>
          {row.passportIssuedBy} <span className="num">{formatDate(row.passportIssuedAt)}</span>
        </span>
      ),
    },
    { id: "inn", header: "ИНН", sortValue: (row) => row.inn, cell: (row) => row.inn || "—" },
    {
      id: "address",
      header: "Адрес",
      sortValue: (row) => row.address,
      cell: (row) => (
        <span className="block max-w-[220px] truncate" title={row.address}>
          {row.address || "—"}
        </span>
      ),
    },
    {
      id: "note",
      header: "Примечание",
      cell: (row) => (
        <span className="block max-w-[240px] truncate" title={row.note}>
          {row.note || "—"}
        </span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Клиенты"
        description="Карточки покупателей. Одинаковый телефон или паспорт повторно не сохраняется."
        actions={
          <Button variant="primary" onClick={() => setOpen(true)}>
            Новый клиент
          </Button>
        }
      />
      <FilterBar>
        <TextField className="w-72" label="Поиск" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ФИО, телефон, паспорт, ИНН, адрес" />
      </FilterBar>
      <DataTable search={false} exportName="clients" rows={rows} columns={columns} getRowId={(row) => row.id} empty="Нет клиентов" />
      <ClientModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function ClientModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const actions = useDemoActions();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [passportSeries, setPassportSeries] = useState("");
  const [inn, setInn] = useState("");
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");

  function close() {
    setError("");
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!fullName.trim() || !phone.trim()) {
      setError("Укажите ФИО и телефон");
      return;
    }
    const result = actions.addClient({
      fullName: fullName.trim(),
      phone: phone.trim(),
      passportSeries: passportSeries.trim(),
      inn: inn.trim(),
      address: address.trim(),
    });
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    setFullName("");
    setPhone("");
    setPassportSeries("");
    setInn("");
    setAddress("");
    setError("");
    onClose();
  }

  return (
    <Modal
      open={open}
      title="Новый клиент"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Отмена</Button>
          <Button variant="primary" type="submit" form="add-client">
            Сохранить
          </Button>
        </>
      }
    >
      <form id="add-client" className="grid grid-cols-2 gap-2" onSubmit={submit}>
        <p className="col-span-2 text-[12px] leading-4 text-muted">Дата рождения и орган выдачи паспорта в новой карточке проставляются автоматически.</p>
        <TextField className="col-span-2" label="ФИО" value={fullName} onChange={(event) => setFullName(event.target.value)} />
        <TextField className="col-span-2" label="Телефон" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+992 90 000 00 00" />
        <TextField label="Паспорт" value={passportSeries} onChange={(event) => setPassportSeries(event.target.value)} />
        <TextField label="ИНН" value={inn} onChange={(event) => setInn(event.target.value)} />
        <TextField className="col-span-2" label="Адрес" value={address} onChange={(event) => setAddress(event.target.value)} />
        {error ? (
          <p className="col-span-2 border border-[#B91C1C] bg-[#FEE2E2] px-2 py-1.5 text-[13px] text-[#7F1D1D]" style={{ borderRadius: 4 }} role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
