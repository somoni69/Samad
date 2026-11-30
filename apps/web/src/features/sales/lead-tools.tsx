"use client";

import { useEffect, useState } from "react";
import { formatDate, projectById, type LeadStage } from "@wedom/shared";
import { Alert, Button, DataTable, Modal, Panel, SelectField, TextArea, TextField, focusFirstInvalid, type DataColumn } from "@wedom/ui";
import { API_URL } from "@/lib/api-client";
import { useDataMode } from "@/lib/data-mode";
import { useRecords, type RecordRow } from "@/lib/records";
import { useDemo } from "@/lib/use-demo";
import { LEAD_STAGES, STAGE_LABEL } from "./labels";

type Campaign = { title: string; text: string; channel: string; stage: LeadStage | "all"; status: "draft" | "sent_manually" };
type TrackedLink = { title: string; url: string; source: string; projectId: string; clicks?: number; clickedAt?: string };

const CHANNELS = ["WhatsApp", "Telegram", "SMS", "Звонок"];
const SOURCES = ["instagram", "facebook", "site", "banner", "whatsapp", "telegram"];

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* clipboard may be blocked; the text stays visible in the list */
    return false;
  }
}

/** Campaign drafts. Nothing is sent from here: the text and the list of numbers are prepared for manual dispatch. */
export function CampaignsPanel() {
  const state = useDemo();
  const records = useRecords<Campaign>("campaign");
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [channel, setChannel] = useState(CHANNELS[0]);
  const [stage, setStage] = useState<LeadStage | "all">("all");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [copyError, setCopyError] = useState("");
  const [markError, setMarkError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ title?: string; text?: string }>({});

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(""), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const audience = (value: LeadStage | "all") => state.leads.filter((lead) => value === "all" || lead.stage === value);

  async function copyList(row: RecordRow<Campaign>, kind: "phones" | "text") {
    const text = kind === "phones" ? audience(row.data.stage).map((lead) => lead.phone).join("\n") : row.data.text;
    if (await copy(text)) {
      setCopyError("");
      setCopied(`${row.key}:${kind}`);
    } else {
      setCopyError("Браузер не разрешил копирование. Выделите текст в таблице и скопируйте вручную.");
    }
  }

  async function create() {
    if (!title.trim() || !text.trim()) {
      setFieldErrors({ title: title.trim() ? undefined : "Укажите название рассылки", text: text.trim() ? undefined : "Напишите текст сообщения" });
      focusFirstInvalid();
      return;
    }
    try {
      await records.save({ title: title.trim(), text: text.trim(), channel, stage, status: "draft" });
      setOpen(false);
      setTitle("");
      setText("");
      setError("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Не удалось сохранить");
    }
  }

  const columns: DataColumn<RecordRow<Campaign>>[] = [
    { id: "date", header: "Создана", numeric: true, sortValue: (row) => row.createdAt, cell: (row) => formatDate(row.createdAt.slice(0, 10)) },
    { id: "title", header: "Название", sortValue: (row) => row.data.title, cell: (row) => row.data.title },
    { id: "channel", header: "Канал", sortValue: (row) => row.data.channel, cell: (row) => row.data.channel },
    { id: "aud", header: "Аудитория", cell: (row) => `${row.data.stage === "all" ? "Все лиды" : STAGE_LABEL[row.data.stage]} · ${audience(row.data.stage).length}` },
    { id: "text", header: "Текст", cell: (row) => <span className="block max-w-[260px] truncate" title={row.data.text}>{row.data.text}</span> },
    { id: "status", header: "Статус", cell: (row) => (row.data.status === "draft" ? "Черновик" : "Отправлена вручную") },
    {
      id: "act",
      header: "Действия",
      cell: (row) => (
        <span className="flex gap-1">
          <Button variant="secondary" className="h-11 px-2 md:h-7" onClick={() => void copyList(row, "phones")}>
            {copied === `${row.key}:phones` ? "Скопировано" : "Номера"}
          </Button>
          <Button variant="secondary" className="h-11 px-2 md:h-7" onClick={() => void copyList(row, "text")}>
            {copied === `${row.key}:text` ? "Скопировано" : "Текст"}
          </Button>
          {row.data.status === "draft" ? (
            <Button variant="secondary" className="h-11 px-2 md:h-7" onClick={() => records.save({ ...row.data, status: "sent_manually" }, row.key).then(() => setMarkError("")).catch((failure) => setMarkError(failure instanceof Error ? failure.message : "Не удалось отметить"))}>
              Отправлена
            </Button>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <Panel className="p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-[12px] leading-4 text-muted">
          Отправка из системы не подключена. Рассылка хранится как черновик: скопируйте текст и список номеров и отправьте из своего мессенджера, затем отметьте «Отправлена».
        </p>
        <Button variant="primary" onClick={() => setOpen(true)}>
          Новая рассылка
        </Button>
      </div>
      <DataTable exportName="campaigns" rows={[...records.items].reverse()} columns={columns} getRowId={(row) => row.key} empty="Рассылок пока нет" />
      {copyError ? <p className="mt-2 text-[12px] text-bad-ink" role="alert">{copyError}</p> : null}
      {markError ? <p className="mt-2 text-[12px] text-bad-ink" role="alert">{markError}</p> : null}
      <Modal
        open={open}
        title="Новая рассылка"
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Отмена</Button>
            <Button variant="primary" onClick={create}>
              Сохранить черновик
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-2">
          <TextField className="col-span-2" label="Название" value={title} error={fieldErrors.title} onChange={(event) => { setTitle(event.target.value); setFieldErrors((prev) => ({ ...prev, title: undefined })); }} />
          <SelectField label="Канал" value={channel} onChange={(event) => setChannel(event.target.value)}>
            {CHANNELS.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </SelectField>
          <SelectField label="Аудитория" value={stage} onChange={(event) => setStage(event.target.value as LeadStage | "all")}>
            <option value="all">Все лиды ({audience("all").length})</option>
            {LEAD_STAGES.map((item) => (
              <option key={item} value={item}>
                {STAGE_LABEL[item]} ({audience(item).length})
              </option>
            ))}
          </SelectField>
          <TextArea className="col-span-2" label="Текст" rows={4} value={text} error={fieldErrors.text} onChange={(event) => { setText(event.target.value); setFieldErrors((prev) => ({ ...prev, text: undefined })); }} />
          {error ? <Alert className="col-span-2">{error}</Alert> : null}
        </div>
      </Modal>
    </Panel>
  );
}

/** Link generator: builds a URL with source tags for ads and keeps the list. In the CRM each link is handed out as a short redirector whose clicks the API counts. */
export function LinksPanel() {
  const state = useDemo();
  const live = useDataMode() === "live";
  const records = useRecords<TrackedLink>("link");
  const [title, setTitle] = useState("");
  const [source, setSource] = useState(SOURCES[0]);
  const [projectId, setProjectId] = useState("");
  const [copiedKey, setCopiedKey] = useState("");
  const [linkError, setLinkError] = useState("");
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const url = `${origin}/?utm_source=${encodeURIComponent(source)}&utm_campaign=${encodeURIComponent(title.trim() || "campaign")}${projectId ? `&project=${encodeURIComponent(projectId)}` : ""}`;
  /** The address given to the buyer: the API counts the hit and forwards it to the campaign page above. */
  const shortUrl = (row: RecordRow<TrackedLink>) => `${API_URL}/links/${encodeURIComponent(row.key)}`;
  const shareUrl = (row: RecordRow<TrackedLink>) => (live ? shortUrl(row) : row.data.url);

  useEffect(() => {
    if (!copiedKey) return;
    const timer = window.setTimeout(() => setCopiedKey(""), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedKey]);

  async function copyUrl(row: RecordRow<TrackedLink>) {
    if (await copy(shareUrl(row))) {
      setLinkError("");
      setCopiedKey(row.key);
    } else {
      setLinkError("Браузер не разрешил копирование. Выделите ссылку в таблице и скопируйте вручную.");
    }
  }

  const columns: DataColumn<RecordRow<TrackedLink>>[] = [
    { id: "title", header: "Название", sortValue: (row) => row.data.title, cell: (row) => row.data.title },
    { id: "source", header: "Источник", cell: (row) => row.data.source },
    { id: "project", header: "ЖК", cell: (row) => projectById(state, row.data.projectId)?.name ?? "Все" },
    ...(live
      ? [{
          id: "clicks",
          header: "Переходы",
          sortValue: (row) => row.data.clicks ?? 0,
          cell: (row: RecordRow<TrackedLink>) => (
            <span className="num" title={row.data.clickedAt ? `Последний переход ${formatDate(row.data.clickedAt)}` : "Переходов ещё не было"}>{row.data.clicks ?? 0}</span>
          ),
        } satisfies DataColumn<RecordRow<TrackedLink>>]
      : []),
    { id: "url", header: "Ссылка", cell: (row) => <span className="num block max-w-[360px] truncate" title={live ? `Ведёт на ${row.data.url}` : row.data.url}>{shareUrl(row)}</span> },
    {
      id: "copy",
      header: "",
      cell: (row) => (
        <Button variant="secondary" className="h-11 px-2 md:h-7" onClick={() => void copyUrl(row)}>
          {copiedKey === row.key ? "Скопировано" : "Копировать"}
        </Button>
      ),
    },
  ];

  return (
    <Panel className="p-3">
      <div className="mb-3 flex items-start justify-between gap-3">
        <p className="max-w-2xl text-[12px] leading-4 text-muted">
          {live
            ? "Генератор ссылок с метками источника. Покупателю выдавайте короткую ссылку из таблицы: сервер считает переход и откроет страницу с метками."
            : "Генератор ссылок с метками источника для рекламы. Переходы здесь не считаются: метки видны в аналитике сайта."}
        </p>
        {live ? (
          <Button variant="secondary" className="h-11 shrink-0 px-2 md:h-7" onClick={() => void records.reload()}>
            Обновить счётчики
          </Button>
        ) : null}
      </div>
      <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_160px_200px_auto] sm:items-end">
        <TextField label="Название кампании" value={title} onChange={(event) => setTitle(event.target.value)} />
        <SelectField label="Источник" value={source} onChange={(event) => setSource(event.target.value)}>
          {SOURCES.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </SelectField>
        <SelectField label="ЖК" value={projectId} onChange={(event) => setProjectId(event.target.value)}>
          <option value="">Все</option>
          {state.projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </SelectField>
        <Button
          variant="primary"
          disabled={!title.trim()}
          onClick={async () => {
            try {
              await records.save({ title: title.trim(), url, source, projectId });
              setLinkError("");
              setTitle("");
            } catch (failure) {
              setLinkError(failure instanceof Error ? failure.message : "Не удалось сохранить ссылку");
            }
          }}
        >
          Сохранить
        </Button>
      </div>
      <p className="num mb-1 break-all border border-line bg-canvas px-2 py-1.5 text-[12px] text-secondary" style={{ borderRadius: "var(--r-ctl)" }}>
        {url}
      </p>
      {live ? <p className="mb-3 text-[12px] leading-4 text-muted">Короткая ссылка для выдачи появится в таблице сразу после сохранения — по ней и считается переход.</p> : null}
      {linkError ? <p className="mb-3 text-[12px] text-bad-ink" role="alert">{linkError}</p> : null}
      <DataTable exportName="links" rows={[...records.items].reverse()} columns={columns} getRowId={(row) => row.key} empty="Ссылок пока нет" />
    </Panel>
  );
}
