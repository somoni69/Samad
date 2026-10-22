"use client";

import { useState } from "react";
import type { SmsTemplate } from "@wedom/shared";
import { Button, DataTable, KpiGrid, Modal, PageHeader, Panel, SelectField, TextArea, TextField, type DataColumn } from "@wedom/ui";
import { apiDelete, apiPatch, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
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
  const live = useDataMode() === "live";
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<SmsTemplate | null>(null);
  const rows = state.smsTemplates.map((row, index) => ({ ...row, n: index + 1 }));

  return (
    <>
      <PageHeader
        title="SMS шаблоны"
        description={live && can.edit ? "Тексты для SMS и WhatsApp. Клик по строке открывает шаблон для правки." : "Тексты для SMS и WhatsApp."}
        actions={
          can.create ? (
            <Button variant="primary" onClick={() => setCreating(true)}>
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
      <DataTable
        exportName={can.export ? "sms" : undefined}
        rows={rows}
        columns={COLUMNS}
        getRowId={(row) => row.id}
        empty="Нет шаблонов"
        onRowClick={live && can.edit ? (row) => setEditing(row) : undefined}
      />
      {creating || editing ? (
        <SmsModal
          key={editing?.id ?? "new"}
          template={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
        />
      ) : null}
    </>
  );
}

function SmsModal({ template, onClose }: { template: SmsTemplate | null; onClose: () => void }) {
  const actions = useDemoActions();
  const [name, setName] = useState(template?.name ?? "");
  const [channel, setChannel] = useState<Channel>(template?.channel ?? "sms");
  const [body, setBody] = useState(template?.body ?? "");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  function close() {
    setError("");
    onClose();
  }

  async function submit() {
    if (saving || deleting) return;
    if (!name.trim() || !body.trim()) {
      setError("Укажите название и текст.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (template) {
        await apiPatch(`/settings/sms-templates/${encodeURIComponent(template.id)}`, { name: name.trim(), channel, body: body.trim() });
        await refreshDomains(["settings"]);
      } else {
        const result = await actions.addSmsTemplate({ name: name.trim(), channel, body: body.trim() });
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
    if (!template) return;
    setDeleting(true);
    setError("");
    try {
      await apiDelete(`/settings/sms-templates/${encodeURIComponent(template.id)}`);
      await refreshDomains(["settings"]);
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
      title={template ? "Шаблон" : "Новый шаблон"}
      onClose={close}
      footer={
        template && confirmDelete ? (
          <>
            <span className="mr-auto text-[12px] text-bad-ink">Шаблон будет удалён без возможности восстановления.</span>
            <Button onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="danger" onClick={remove} disabled={deleting}>
              {deleting ? "Удаляю…" : "Удалить безвозвратно"}
            </Button>
          </>
        ) : (
          <>
            {template ? (
              <span className="mr-auto">
                <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={saving}>
                  Удалить шаблон
                </Button>
              </span>
            ) : null}
            <Button onClick={close} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="primary" disabled={saving || deleting} onClick={submit}>
              {saving ? "Сохраняю…" : "Сохранить"}
            </Button>
          </>
        )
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
