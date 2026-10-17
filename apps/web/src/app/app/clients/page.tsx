"use client";

import { useMemo, useState, type FormEvent } from "react";
import { formatDate, type Client } from "@wedom/shared";
import { Button, DataTable, FilterBar, Modal, PageHeader, TextField, type DataColumn } from "@wedom/ui";
import { scanObjectUrl, uploadScan, useRecords } from "@/lib/records";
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

  const scans = useRecords<ScanDoc>("client_scan");
  const scansOf = (phone: string) => scans.items.find((row) => row.data.phoneKey === phoneKey(phone))?.data.files ?? [];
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
    {
      id: "scans",
      header: "Сканы",
      sortValue: (row) => scansOf(row.phone).length,
      cell: (row) => {
        const files = scansOf(row.phone);
        if (!files.length) return <span className="text-muted">—</span>;
        return (
          <span className="flex flex-wrap gap-1" onClick={(event) => event.stopPropagation()}>
            {files.map((file, index) => (
              <button
                key={file.name}
                type="button"
                className="h-11 border border-line px-2 text-[12px] text-navy hover:bg-canvas md:h-7"
                style={{ borderRadius: 4 }}
                onClick={async () => {
                  const url = await scanObjectUrl(file.name);
                  if (url) window.open(url, "_blank", "noopener");
                }}
              >
                Скан {index + 1}
              </button>
            ))}
          </span>
        );
      },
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

type ScanDoc = { phoneKey: string; fullName: string; files: { name: string; original: string }[] };
const phoneKey = (phone: string) => phone.replace(/\D/g, "");

/** Pulls fields out of pasted document text by pattern. This is not image recognition: it only reads text the user already has. */
function parseDocumentText(text: string) {
  const name = text.match(/([А-ЯЁ][а-яё]+(?:\s+[А-ЯЁ][а-яё]+){1,2})/)?.[1] ?? "";
  const phone = text.match(/(?:\+?992)[\s\-()]*\d{2}[\s\-()]*\d{3}[\s\-()]*\d{2}[\s\-()]*\d{2}/)?.[0] ?? "";
  const passport = text.match(/\b[A-ZА-Я]{1,2}\s?\d{6,9}\b/)?.[0] ?? "";
  const inn = text.match(/(?:ИНН|INN)[^\d]{0,6}(\d{9,12})/i)?.[1] ?? "";
  return { name, phone: phone.trim(), passport, inn };
}

function ClientModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const actions = useDemoActions();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [passportSeries, setPassportSeries] = useState("");
  const [passportIssuedBy, setPassportIssuedBy] = useState("");
  const [passportIssuedAt, setPassportIssuedAt] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [inn, setInn] = useState("");
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [pasted, setPasted] = useState("");
  const [parseNote, setParseNote] = useState("");
  const scans = useRecords<ScanDoc>("client_scan");

  function assist() {
    const found = parseDocumentText(pasted);
    if (found.name) setFullName(found.name);
    if (found.phone) setPhone(found.phone);
    if (found.passport) setPassportSeries(found.passport);
    if (found.inn) setInn(found.inn);
    const filled = [found.name && "ФИО", found.phone && "телефон", found.passport && "паспорт", found.inn && "ИНН"].filter(Boolean);
    setParseNote(filled.length ? `Заполнено по тексту: ${filled.join(", ")}. Проверьте поля.` : "В тексте ничего не найдено. Введите поля вручную.");
  }

  function close() {
    setError("");
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!fullName.trim() || !phone.trim()) {
      setError("Укажите ФИО и телефон");
      return;
    }
    const result = await actions.addClient({
      fullName: fullName.trim(),
      phone: phone.trim(),
      passportSeries: passportSeries.trim(),
      passportIssuedBy: passportIssuedBy.trim(),
      passportIssuedAt: passportIssuedAt,
      birthDate,
      inn: inn.trim(),
      address: address.trim(),
    });
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    const failed: string[] = [];
    if (files.length) {
      const stored: ScanDoc["files"] = [];
      for (const file of files.slice(0, 4)) {
        const uploaded = await uploadScan(file);
        if ("name" in uploaded) stored.push({ name: uploaded.name, original: file.name });
        else failed.push(`«${file.name}»: ${uploaded.error}`);
      }
      if (stored.length) await scans.save({ phoneKey: phoneKey(phone), fullName: fullName.trim(), files: stored }, phoneKey(phone));
    }
    if (failed.length) {
      // The client is saved, so the form must not silently pretend everything went through.
      setFiles([]);
      setError(`Клиент добавлен, но сканы не загружены — ${failed.join("; ")}`);
      return;
    }
    setFiles([]);
    setPasted("");
    setParseNote("");
    setFullName("");
    setPhone("");
    setPassportSeries("");
    setPassportIssuedBy("");
    setPassportIssuedAt("");
    setBirthDate("");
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
        <TextField className="col-span-2" label="ФИО" value={fullName} onChange={(event) => setFullName(event.target.value)} />
        <TextField className="col-span-2" label="Телефон" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+992 90 000 00 00" />
        <TextField label="Паспорт" value={passportSeries} onChange={(event) => setPassportSeries(event.target.value)} />
        <TextField label="ИНН" value={inn} onChange={(event) => setInn(event.target.value)} />
        <TextField label="Дата рождения" type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} />
        <TextField label="Паспорт выдан" type="date" value={passportIssuedAt} onChange={(event) => setPassportIssuedAt(event.target.value)} />
        <TextField className="col-span-2" label="Орган выдачи" value={passportIssuedBy} onChange={(event) => setPassportIssuedBy(event.target.value)} />
        <TextField className="col-span-2" label="Адрес" value={address} onChange={(event) => setAddress(event.target.value)} />
        <div className="col-span-2 border border-line bg-canvas p-2" style={{ borderRadius: 6 }}>
          <p className="text-[12px] font-medium text-ink">Сканы паспорта (необязательно, до 4 файлов)</p>
          <p className="mt-0.5 text-[12px] text-muted">PNG, JPEG, WebP или PDF до 1,4 МБ. Файлы хранятся на сервере и открываются только после входа.</p>
          <input
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,application/pdf"
            aria-label="Сканы паспорта"
            className="mt-1.5 block w-full text-[12px] text-secondary file:mr-2 file:h-8 file:border file:border-line file:bg-surface file:px-2 file:text-[12px] file:text-ink"
            onChange={(event) => setFiles(Array.from(event.target.files ?? []).slice(0, 4))}
          />
          {files.length ? <p className="mt-1 text-[12px] text-secondary">Выбрано: {files.map((file) => file.name).join(", ")}</p> : null}
        </div>
        <div className="col-span-2 border border-line bg-canvas p-2" style={{ borderRadius: 6 }}>
          <p className="text-[12px] font-medium text-ink">Разбор текста документа</p>
          <p className="mt-0.5 text-[12px] text-muted">Распознавания по фотографии нет. Вставьте текст из документа или сообщения, поля заполнятся по шаблону, проверьте их.</p>
          <textarea
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
            rows={2}
            className="mt-1.5 w-full border border-line bg-surface px-2 py-1.5 text-[13px] text-ink outline-none focus:border-navy"
            style={{ borderRadius: 6 }}
            aria-label="Текст документа"
          />
          <div className="mt-1.5 flex items-center gap-2">
            <Button disabled={!pasted.trim()} onClick={assist}>
              Разобрать текст
            </Button>
            {parseNote ? <span className="text-[12px] text-secondary">{parseNote}</span> : null}
          </div>
        </div>
        {error ? (
          <p className="col-span-2 border border-[#B91C1C] bg-[#FEE2E2] px-2 py-1.5 text-[13px] text-[#7F1D1D]" style={{ borderRadius: 4 }} role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
