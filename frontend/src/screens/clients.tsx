"use client";

import { useMemo, useState, type FormEvent } from "react";
import { birthDateProblem, formatDate, innProblem, pastDateProblem, phoneMatchKey, phoneProblem, textMatches, type Client } from "@wedom/shared";
import { Alert, Button, DataTable, FileField, Modal, PageHeader, TextArea, TextField, focusFirstInvalid, type DataColumn } from "@wedom/ui";
import { scanObjectUrl, uploadScan, useRecords } from "@/lib/records";
import { useJumpApply } from "@/lib/find-param";
import { useAppState, useActions } from "@/lib/app-state";
import { useCan } from "@/lib/permissions";
import { PhoneActions } from "@/features/sales/phone-actions";

type ClientRow = Client & { n: number };

export default function ClientsPage() {
  const state = useAppState();
  const can = useCan("clients");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  // Переход из палитры приносит термин в поле поиска, а попадание в человека сразу открывает карточку: за ней
  // туда и шли. Карточка доступна только роли, которой можно править клиента — остальным показываем список.
  useJumpApply((jump) => {
    if (jump.find) setSearch(jump.find);
    if (!jump.cardId || !can.edit) return;
    const client = state.clients.find((item) => item.id === jump.cardId);
    if (client) setEditing(client);
  });
  const needle = search.trim();
  const rows = useMemo<ClientRow[]>(() => {
    return state.clients
      .filter((client) => {
        return textMatches(
          [client.fullName, client.phone, client.passportSeries, client.inn, client.address, client.note, client.passportIssuedBy].join(" "),
          needle,
        );
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, "ru"))
      .map((client, index) => ({ ...client, n: index + 1 }));
  }, [state.clients, needle]);

  const scans = useRecords<ScanDoc>("client_scan");
  const scansOf = (phone: string) => {
    const key = phoneKey(phone);
    return scans.items.find((row) => row.key === key || row.data.phoneKey === key)?.data.files ?? [];
  };
  const columns: DataColumn<ClientRow>[] = [
    { id: "n", header: "№", numeric: true, width: "56px", sortValue: (row) => row.n, cell: (row) => row.n },
    { id: "name", header: "ФИО", pin: true, card: "title", sortValue: (row) => row.fullName, cell: (row) => row.fullName },
    { id: "phone", header: "Телефон", card: "value", sortValue: (row) => row.phone, cell: (row) => <PhoneActions phone={row.phone} /> },
    { id: "birth", header: "Дата рождения", numeric: true, sortValue: (row) => row.birthDate, cell: (row) => (row.birthDate ? formatDate(row.birthDate) : "—") },
    { id: "passport", header: "Паспорт", card: "value", sortValue: (row) => row.passportSeries, cell: (row) => row.passportSeries || "—" },
    {
      id: "issued",
      header: "Кем и когда выдан",
      sortValue: (row) => row.passportIssuedAt,
      cell: (row) =>
        row.passportIssuedBy || row.passportIssuedAt ? (
          <span>
            {row.passportIssuedBy} {row.passportIssuedAt ? <span className="num">{formatDate(row.passportIssuedAt)}</span> : null}
          </span>
        ) : (
          "—"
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
              <Button
                key={file.name}
                className="h-11 px-2 text-[12px] md:h-7"
                onClick={async () => {
                  const url = await scanObjectUrl(file.name);
                  if (url) window.open(url, "_blank", "noopener");
                }}
              >
                Скан {index + 1}
              </Button>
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
      header: "Примечание", hideByDefault: true,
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
        actions={
          can.create ? (
            <Button variant="primary" onClick={() => setOpen(true)}>
              Новый клиент
            </Button>
          ) : null
        }
      />
      <DataTable
        compactTools
        search={false}
        toolbar={<TextField className="w-full sm:w-72" aria-label="Поиск" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ФИО, телефон, паспорт, ИНН, адрес" />}
        exportName="clients"
        rows={rows}
        columns={columns}
        getRowId={(row) => row.id}
        empty="Нет клиентов"
        onRowClick={can.edit ? (row) => setEditing(row) : undefined}
      />
      <ClientModal
        key={editing?.id ?? "new"}
        open={open || Boolean(editing)}
        client={editing}
        onClose={() => {
          setOpen(false);
          setEditing(null);
        }}
      />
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

function ClientModal({ open, client, onClose }: { open: boolean; client: Client | null; onClose: () => void }) {
  const actions = useActions();
  const state = useAppState();
  const can = useCan("clients");
  const editing = client !== null;
  // A scan is attached to an existing card as much as to a new one, so either right is enough — as on the server.
  const canAttachScans = can.create || can.edit;
  const [fullName, setFullName] = useState(client?.fullName ?? "");
  const [phone, setPhone] = useState(client?.phone ?? "");
  const [passportSeries, setPassportSeries] = useState(client?.passportSeries ?? "");
  const [passportIssuedBy, setPassportIssuedBy] = useState(client?.passportIssuedBy ?? "");
  const [passportIssuedAt, setPassportIssuedAt] = useState(client?.passportIssuedAt ?? "");
  const [birthDate, setBirthDate] = useState(client?.birthDate ?? "");
  const [inn, setInn] = useState(client?.inn ?? "");
  const [address, setAddress] = useState(client?.address ?? "");
  const [note, setNote] = useState(client?.note ?? "");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ fullName?: string; phone?: string; inn?: string; birthDate?: string; passportIssuedAt?: string }>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [pasted, setPasted] = useState("");
  const [parseNote, setParseNote] = useState("");
  const scans = useRecords<ScanDoc>("client_scan");
  const originalKey = client ? phoneKey(client.phone) : "";
  const existingScanFiles = client
    ? scans.items.find((row) => row.key === originalKey || row.data.phoneKey === originalKey)?.data.files ?? []
    : [];
  const roomForFiles = Math.max(0, 4 - existingScanFiles.length);

  async function openScan(name: string) {
    const url = await scanObjectUrl(name);
    if (url) window.open(url, "_blank", "noopener");
  }

  function assist() {
    const found = parseDocumentText(pasted);
    if (found.name) setFullName(found.name);
    if (found.phone) setPhone(found.phone);
    if (found.passport) setPassportSeries(found.passport);
    if (found.inn) setInn(found.inn);
    if (found.name || found.phone) setFieldErrors({});
    const filled = [found.name && "ФИО", found.phone && "телефон", found.passport && "паспорт", found.inn && "ИНН"].filter(Boolean);
    setParseNote(filled.length ? `Заполнено по тексту: ${filled.join(", ")}. Проверьте поля.` : "В тексте ничего не найдено. Введите поля вручную.");
  }

  function close() {
    setError("");
    setFieldErrors({});
    onClose();
  }

  async function remove() {
    if (!client) return;
    setDeleting(true);
    setDeleteError("");
    const result = await actions.deleteClient(client.id);
    setDeleting(false);
    if (!result.ok) {
      // Отказ стоит рядом с кнопкой «Удалить»: плашка внизу длинного окна оставалась за краем экрана.
      setDeleteError(result.reason);
      return;
    }
    onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || deleting) return;
    const form = event.currentTarget;
    // Окно длинное (паспорт, сканы): ошибка стоит у своего поля, а не плашкой внизу, откуда её не видно.
    const found: typeof fieldErrors = {};
    if (!fullName.trim()) found.fullName = "Укажите ФИО";
    const phoneError = phoneProblem(phone);
    if (phoneError) found.phone = phoneError;
    else {
      // Телефон — логин в кабинет покупателя: второй клиент с тем же номером не сможет войти.
      const key = phoneMatchKey(phone);
      const twin = state.clients.find((row) => row.id !== client?.id && phoneMatchKey(row.phone) === key);
      if (twin) found.phone = `Этот телефон уже у клиента ${twin.fullName}`;
    }
    const innError = innProblem(inn);
    if (innError) found.inn = innError;
    const birthError = birthDateProblem(birthDate, state.today);
    if (birthError) found.birthDate = birthError;
    const issuedError = pastDateProblem(passportIssuedAt, state.today, "Дата выдачи");
    if (issuedError) found.passportIssuedAt = issuedError;
    setFieldErrors(found);
    if (Object.keys(found).length > 0) {
      setError("");
      focusFirstInvalid(form);
      return;
    }
    setSaving(true);
    const result = client
      ? await actions.updateClient(client.id, {
          fullName: fullName.trim(),
          phone: phone.trim(),
          passportSeries: passportSeries.trim(),
          passportIssuedBy: passportIssuedBy.trim(),
          passportIssuedAt,
          birthDate,
          inn: inn.trim(),
          address: address.trim(),
          note: note.trim(),
        })
      : await actions.addClient({
          fullName: fullName.trim(),
          phone: phone.trim(),
          passportSeries: passportSeries.trim(),
          passportIssuedBy: passportIssuedBy.trim(),
          passportIssuedAt,
          birthDate,
          inn: inn.trim(),
          address: address.trim(),
        });
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    if (client) {
      const nextKey = phoneKey(phone);
      const stored = [...existingScanFiles];
      const problems: string[] = [];
      const toUpload = files.slice(0, roomForFiles);
      if (files.length > roomForFiles) problems.push("можно хранить не больше 4 сканов");
      for (const file of toUpload) {
        const uploaded = await uploadScan(file);
        if ("name" in uploaded) stored.push({ name: uploaded.name, original: file.name });
        else problems.push(`«${file.name}»: ${uploaded.error}`);
      }
      const scanChanged = toUpload.length > 0 || nextKey !== originalKey || fullName.trim() !== client.fullName;
      if (stored.length && scanChanged) {
        try {
          await scans.save({ phoneKey: nextKey, fullName: fullName.trim(), files: stored }, nextKey);
        } catch (scanError) {
          problems.push(`сканы не сохранены — ${scanError instanceof Error ? scanError.message : "ошибка"}`);
        }
      }
      setFiles([]);
      setPasted("");
      setParseNote("");
      if (problems.length) {
        setError(`Клиент сохранён, но со сканами есть проблемы — ${problems.join("; ")}`);
        return;
      }
      onClose();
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

  const scanSection = (
    <div className="col-span-2 border border-line bg-canvas p-2" style={{ borderRadius: "var(--r-ctl)" }}>
      <p className="text-[12px] font-medium text-ink">{editing ? "Сканы паспорта" : "Сканы паспорта (необязательно, до 4 файлов)"}</p>
      {editing ? (
        existingScanFiles.length > 0 ? (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {existingScanFiles.map((file, index) => (
              <Button key={file.name} className="h-8 px-2 text-[12px]" onClick={() => void openScan(file.name)}>
                Скан {index + 1}
              </Button>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-[12px] text-muted">Сканов пока нет.</p>
        )
      ) : null}
      {(!editing || canAttachScans) && (!editing || roomForFiles > 0) ? (
        <FileField
          className="mt-1.5"
          multiple
          accept="image/png,image/jpeg,image/webp,application/pdf"
          aria-label="Сканы паспорта"
          text={editing ? "Добавить файлы" : "Выбрать файлы"}
          names={files.map((file) => file.name)}
          onChange={(event) => setFiles(Array.from(event.target.files ?? []).slice(0, editing ? roomForFiles : 4))}
        />
      ) : null}
      <p className="mt-0.5 text-[12px] text-muted">
        {editing
          ? roomForFiles > 0
            ? `Можно добавить ещё ${roomForFiles} из 4. Новые файлы сохранятся с карточкой.`
            : "Достигнут лимит: 4 скана."
          : "PNG, JPEG, WebP или PDF до 1,4 МБ. Файлы хранятся на сервере и открываются только после входа."}
      </p>
      {editing && !canAttachScans ? <p className="mt-1 text-[12px] text-muted">Добавлять сканы может роль с правом создавать или изменять карточки.</p> : null}
    </div>
  );

  const parseSection = (
    <div className="col-span-2 border border-line bg-canvas p-2" style={{ borderRadius: "var(--r-ctl)" }}>
      <p className="text-[12px] font-medium text-ink">Разбор текста документа</p>
      <p className="mt-0.5 text-[12px] text-muted">Распознавания по фотографии нет. Вставьте текст из документа или сообщения, поля заполнятся по шаблону, проверьте их.</p>
      <TextArea
        className="mt-1.5"
        rows={2}
        value={pasted}
        onChange={(event) => setPasted(event.target.value)}
        aria-label="Текст документа"
      />
      <div className="mt-1.5 flex items-center gap-2">
        <Button disabled={!pasted.trim()} onClick={assist}>
          Разобрать текст
        </Button>
        {parseNote ? <span className="text-[12px] text-secondary">{parseNote}</span> : null}
      </div>
    </div>
  );

  return (
    <Modal
      open={open}
      title={client ? "Карточка клиента" : "Новый клиент"}
      onClose={close}
      footer={
        client && can.edit && confirmDelete ? (
          <>
            <span className="mr-auto text-[12px] text-bad-ink" role={deleteError ? "alert" : undefined}>
              {deleteError || "Карточка будет удалена без возможности восстановления."}
            </span>
            <Button onClick={() => { setConfirmDelete(false); setDeleteError(""); }} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="danger" onClick={remove} disabled={deleting || Boolean(deleteError)}>
              {deleting ? "Удаляю…" : "Удалить безвозвратно"}
            </Button>
          </>
        ) : (
          <>
            {client && can.edit ? (
              <span className="mr-auto">
                <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={saving || deleting}>
                  Удалить клиента
                </Button>
              </span>
            ) : null}
            <Button onClick={close}>Отмена</Button>
            <Button variant="primary" type="submit" form="add-client" disabled={saving || deleting}>
              {saving ? "Сохраняю…" : "Сохранить"}
            </Button>
          </>
        )
      }
    >
      <form id="add-client" className="grid grid-cols-2 gap-2" onSubmit={submit}>
        <TextField className="col-span-2" label="ФИО" value={fullName} error={fieldErrors.fullName} onChange={(event) => { setFullName(event.target.value); setFieldErrors((prev) => (prev.fullName ? { ...prev, fullName: undefined } : prev)); }} />
        <TextField className="col-span-2" label="Телефон" value={phone} error={fieldErrors.phone} onChange={(event) => { setPhone(event.target.value); setFieldErrors((prev) => (prev.phone ? { ...prev, phone: undefined } : prev)); }} placeholder="+992 90 000 00 00" />
        <TextField label="Паспорт" value={passportSeries} onChange={(event) => setPassportSeries(event.target.value)} />
        <TextField label="ИНН" inputMode="numeric" value={inn} error={fieldErrors.inn} onChange={(event) => { setInn(event.target.value); setFieldErrors((prev) => (prev.inn ? { ...prev, inn: undefined } : prev)); }} />
        <TextField label="Дата рождения" type="date" max={state.today} value={birthDate} error={fieldErrors.birthDate} onChange={(event) => { setBirthDate(event.target.value); setFieldErrors((prev) => (prev.birthDate ? { ...prev, birthDate: undefined } : prev)); }} />
        <TextField label="Паспорт выдан" type="date" max={state.today} value={passportIssuedAt} error={fieldErrors.passportIssuedAt} onChange={(event) => { setPassportIssuedAt(event.target.value); setFieldErrors((prev) => (prev.passportIssuedAt ? { ...prev, passportIssuedAt: undefined } : prev)); }} />
        <TextField className="col-span-2" label="Орган выдачи" value={passportIssuedBy} onChange={(event) => setPassportIssuedBy(event.target.value)} />
        <TextField className="col-span-2" label="Адрес" value={address} onChange={(event) => setAddress(event.target.value)} />
        {editing ? (
          <TextArea className="col-span-2" rows={2} label="Примечание" value={note} onChange={(event) => setNote(event.target.value)} />
        ) : null}
        <>
          {scanSection}
          {parseSection}
        </>
        {error ? (
          <Alert className="col-span-2">
            {error}
          </Alert>
        ) : null}
      </form>
    </Modal>
  );
}
