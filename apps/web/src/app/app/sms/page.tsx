"use client";

import { useState } from "react";
import type { SmsTemplate } from "@wedom/shared";
import { Button, DataTable, KpiGrid, Modal, PageHeader, Panel, SelectField, TextArea, TextField, type DataColumn } from "@wedom/ui";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";

const VARIABLES = ["{client_name}", "{amount}", "{due_date}", "{contract_num}", "{lk_url}"] as const;

type Channel = "sms" | "whatsapp";
type SmsRow = SmsTemplate & { n: number };

const CHANNEL_LABEL: Record<Channel, string> = {
  sms: "SMS",
  whatsapp: "WhatsApp",
};

const COLUMNS: DataColumn<SmsRow>[] = [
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
    width: "220px",
    sortValue: (row) => row.name,
    cell: (row) => row.name,
  },
  {
    id: "channel",
    header: "Канал",
    width: "120px",
    sortValue: (row) => CHANNEL_LABEL[row.channel],
    cell: (row) => CHANNEL_LABEL[row.channel],
  },
  {
    id: "body",
    header: "Текст",
    wrap: true,
    sortValue: (row) => row.body,
    cell: (row) => row.body,
  },
];

export default function SmsPage() {
  const state = useDemo();
  const can = useCan("sms");
  const [open, setOpen] = useState(false);
  const rows = state.smsTemplates.map((row, index) => ({ ...row, n: index + 1 }));

  return (
    <>
      <PageHeader
        title="SMS шаблоны"
        description="Тексты для SMS и WhatsApp."
        actions={
          can.create ? (
            <Button variant="primary" onClick={() => setOpen(true)}>
              + Шаблон
            </Button>
          ) : null
        }
      />
      <KpiGrid items={[{ label: "Шаблоны", value: String(rows.length) }]} />
      <Panel className="mb-3 px-3 py-2 text-[13px] text-secondary">
        Переменные{" "}
        {VARIABLES.map((token) => (
          <span key={token} className="num ml-2 text-ink">
            {token}
          </span>
        ))}
      </Panel>
      <DataTable exportName={can.export ? "sms" : undefined} rows={rows} columns={COLUMNS} getRowId={(row) => row.id} empty="Нет шаблонов" />
      {open ? <SmsModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function SmsModal({ onClose }: { onClose: () => void }) {
  const actions = useDemoActions();
  const [name, setName] = useState("");
  const [channel, setChannel] = useState<Channel>("sms");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (saving) return;
    if (!name.trim() || !body.trim()) {
      setError("Укажите название и текст.");
      return;
    }
    setSaving(true);
    const result = await actions.addSmsTemplate({ name: name.trim(), channel, body: body.trim() });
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
      title="Новый шаблон"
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
        <SelectField label="Канал" value={channel} onChange={(event) => setChannel(event.target.value as Channel)}>
          <option value="sms">SMS</option>
          <option value="whatsapp">WhatsApp</option>
        </SelectField>
        <TextArea label="Текст" value={body} onChange={(event) => setBody(event.target.value)} />
        <p className="text-[12px] text-muted">
          Переменные: <span className="num text-ink">{VARIABLES.join(" ")}</span>
        </p>
        {error ? <p className="text-[12px] text-bad-ink" role="alert">{error}</p> : null}
      </div>
    </Modal>
  );
}
