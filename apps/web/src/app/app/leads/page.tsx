"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Building2, CalendarDays, MessageCircle, Pencil, Phone, Trash2, User } from "lucide-react";
import {
  employeeById,
  formatDate,
  formatDateTime,
  formatMoney,
  projectById,
  shiftDays,
  telHref,
  textMatches,
  whatsappHref,
  type Lead,
  type LeadSource,
  type LeadStage,
} from "@wedom/shared";
import { Button, DataTable, FilterBar, KpiGrid, Modal, NumberField, PageHeader, Panel, Select, SelectField, Switch, Tabs, TextArea, TextField, type DataColumn } from "@wedom/ui";
import { run } from "@/lib/action-feedback";
import { addLeadContactNote } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
import { useFindTerm } from "@/lib/find-param";
import { useCan } from "@/lib/permissions";
import { formatStatInt, usePublishHeaderStats } from "@/lib/header-stats";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { useStickyList } from "@/lib/use-sticky-list";
import { LEAD_STAGES, SOURCE_LABEL, SOURCE_TONE, STAGE_LABEL, STAGE_MARK } from "@/features/sales/labels";
import { CampaignsPanel, LinksPanel } from "@/features/sales/lead-tools";
import { LeadSummary } from "@/features/sales/lead-summary";
import { PhoneActions } from "@/features/sales/phone-actions";

type LeadFilter = "all" | "waiting" | "overdue" | "mine" | "today";

export default function LeadsPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const live = useDataMode() === "live";
  const can = useCan("leads");
  const pathname = usePathname();
  const base = pathname.startsWith("/crm") ? "/crm" : pathname.startsWith("/demo") ? "/demo" : "/app";
  const [tab, setTab] = useState("funnel");
  const [filter, setFilter] = useState<LeadFilter>("all");
  const [open, setOpen] = useState(false);
  const [presetStage, setPresetStage] = useState<LeadStage>("new");
  const [editing, setEditing] = useState<Lead | null>(null);
  const [collapsed, toggleStage] = useStickyList<LeadStage>("wedom.leads.collapsed", ["contract", "lost"]);
  const pending = useRef<{ name: string; phone: string; stage: LeadStage } | null>(null);
  const [query, setQuery] = useState("");
  // A Ctrl+K jump brings its term into the funnel filter.
  const findTerm = useFindTerm();
  useEffect(() => {
    if (findTerm) setQuery(findTerm);
  }, [findTerm]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<LeadStage | null>(null);
  const waiting = state.leads.filter((lead) => lead.waiting).length;
  const reminders = state.leads.filter((lead) => lead.nextFollowupAt).length;
  const mineId = state.users.find((user) => user.id === state.sessionUserId)?.employeeId ?? "";
  const needle = query.trim();
  const visible = useMemo(
    () => state.leads.filter((lead) => matchLead(lead, filter, state.today, mineId) && textMatches(`${lead.clientName} ${lead.phone}`, needle)),
    [state.leads, state.today, filter, needle, mineId],
  );
  useEffect(() => {
    const wanted = pending.current;
    if (!wanted) return;
    const lead = state.leads.find((row) => row.clientName === wanted.name && row.phone === wanted.phone && row.stage === "new");
    if (!lead) return;
    pending.current = null;
    void run(actions.moveLead(lead.id, wanted.stage));
  }, [state.leads, actions]);
  const countOf = (value: LeadFilter) => state.leads.filter((lead) => matchLead(lead, value, state.today, mineId)).length;
  const mineName = employeeById(state, mineId)?.fullName;
  const editingLead = editing ? state.leads.find((row) => row.id === editing.id) ?? editing : null;

  const visibleNew = visible.filter((lead) => lead.stage === "new").length;
  const visibleWaiting = visible.filter((lead) => lead.waiting).length;
  const visibleActive = visible.filter((lead) => lead.stage !== "contract" && lead.stage !== "lost").length;

  usePublishHeaderStats(
    [
      { label: "В выборке", value: formatStatInt(visible.length) },
      { label: "Новых", value: formatStatInt(visibleNew) },
      { label: "В работе", value: formatStatInt(visibleActive), tone: "info" },
      { label: "Ждут ответа", value: formatStatInt(visibleWaiting), tone: visibleWaiting > 0 ? "warning" : "default" },
    ],
    "leads",
  );

  const tabs = [
    ...(live ? [{ id: "summary", label: "Сводка" }] : []),
    { id: "funnel", label: "Воронка" },
    { id: "clients", label: "Клиенты" },
    { id: "reminders", label: "Напоминания" },
    { id: "campaigns", label: "Рассылки" },
    { id: "links", label: "Ссылки" },
  ];

  return (
    <div>
      <PageHeader
        title="Лиды"
        description="Воронка от новой заявки до договора. Напоминания — лиды с датой следующего контакта."
        actions={
          can.create ? (
            <Button
              variant="primary"
              onClick={() => {
                setPresetStage("new");
                setOpen(true);
              }}
            >
              Новый лид
            </Button>
          ) : null
        }
      />
      <KpiGrid
        items={[
          { label: "Лиды", value: String(state.leads.length) },
          { label: "Ждут ответа", value: String(waiting) },
          ...(live ? [{ label: "Просрочено", value: String(state.leads.filter((lead) => isOverdue(lead, state.today)).length) }] : []),
          { label: "Напоминания", value: String(reminders) },
        ]}
      />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "summary" ? (
        <LeadSummary
          onShowOverdue={() => {
            setFilter("overdue");
            setTab("funnel");
          }}
          onOpenLead={(lead) => setEditing(lead)}
        />
      ) : tab === "campaigns" ? (
        <CampaignsPanel />
      ) : tab === "links" ? (
        <LinksPanel />
      ) : tab === "clients" ? (
        <Panel className="p-4">
          <p className="max-w-xl text-[13px] leading-5 text-secondary">
            Карточки покупателей с паспортом, ИНН и адресом ведутся отдельным журналом.
          </p>
          <Link
            href={`${base}/clients`}
            className="mt-3 inline-flex h-8 items-center bg-navy px-3 text-[13px] font-medium text-on-navy"
            style={{ borderRadius: 2 }}
          >
            Открыть клиентов
          </Link>
          <p className="num mt-3 text-[13px] text-ink">{state.clients.length} карточек</p>
        </Panel>
      ) : (
        <>
          <FilterBar>
            <FilterButton active={filter === "all"} onClick={() => setFilter("all")}>
              Все {countOf("all")}
            </FilterButton>
            <FilterButton active={filter === "waiting"} onClick={() => setFilter("waiting")}>
              Ждут ответа {countOf("waiting")}
            </FilterButton>
            {live ? (
              <FilterButton active={filter === "overdue"} onClick={() => setFilter("overdue")}>
                Просрочено {countOf("overdue")}
              </FilterButton>
            ) : null}
            <FilterButton active={filter === "mine"} onClick={() => setFilter("mine")} title={mineName}>
              Мои {countOf("mine")}
            </FilterButton>
            <FilterButton active={filter === "today"} onClick={() => setFilter("today")}>
              Задачи на сегодня {countOf("today")}
            </FilterButton>
            <TextField className="ml-auto w-full sm:w-72" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по всем лидам: имя, номер" aria-label="Поиск по лидам" />
          </FilterBar>
          {tab === "funnel" ? (
            <div className="overflow-x-auto">
              <div className="grid gap-2" style={{ gridTemplateColumns: LEAD_STAGES.map((stage) => (collapsed.includes(stage) ? "44px" : "minmax(216px, 1fr)")).join(" "), minWidth: 216 * (LEAD_STAGES.length - collapsed.length) + 44 * collapsed.length }}>
                {LEAD_STAGES.map((stage) => {
                  const items = visible.filter((lead) => lead.stage === stage);
                  if (collapsed.includes(stage)) {
                    return (
                      <button
                        key={stage}
                        type="button"
                        onClick={() => toggleStage(stage)}
                        onDragOver={(event) => {
                          if (!dragId) return;
                          event.preventDefault();
                        }}
                        onDrop={(event) => {
                          event.preventDefault();
                          const lead = state.leads.find((row) => row.id === (event.dataTransfer.getData("text/plain") || dragId));
                          setDragId(null);
                          if (lead && lead.stage !== stage) void run(actions.moveLead(lead.id, stage));
                        }}
                        aria-label={`Развернуть колонку ${STAGE_LABEL[stage]}`}
                        title="Развернуть"
                        className="flex min-h-40 flex-col items-center gap-2 border border-line bg-surface py-2 text-[13px] text-ink hover:bg-canvas"
                        style={{ borderRadius: 2, borderTop: `2px solid ${STAGE_MARK[stage]}` }}
                      >
                        <span className="num text-secondary">{items.length}</span>
                        <span className="font-medium" style={{ writingMode: "vertical-rl" }}>
                          {STAGE_LABEL[stage]}
                        </span>
                      </button>
                    );
                  }
                  return (
                    <div
                      key={stage}
                      onDragOver={(event) => {
                        if (!dragId) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                        if (overStage !== stage) setOverStage(stage);
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        const id = event.dataTransfer.getData("text/plain") || dragId;
                        const lead = state.leads.find((row) => row.id === id);
                        setDragId(null);
                        setOverStage(null);
                        if (lead && lead.stage !== stage) void run(actions.moveLead(lead.id, stage));
                      }}
                    >
                    <Panel className={`min-w-[216px] p-2 transition-colors duration-[120ms] ${overStage === stage && dragId ? "!border-navy !bg-tint" : ""}`}>
                      <div className="mb-2 h-0.5" style={{ background: STAGE_MARK[stage] }} />
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <h2 className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{STAGE_LABEL[stage]}</h2>
                        <span className="num text-[12px] text-secondary">{items.length}</span>
                        {can.create ? (
                          <button
                            type="button"
                            aria-label={`Добавить лид в этап ${STAGE_LABEL[stage]}`}
                            title="Добавить лид"
                            className="grid h-11 w-11 place-items-center border border-line text-[15px] md:h-7 md:w-7 leading-none text-navy hover:bg-canvas"
                            style={{ borderRadius: 2 }}
                            onClick={() => {
                              setPresetStage(stage);
                              setOpen(true);
                            }}
                          >
                            +
                          </button>
                        ) : null}
                        {stage === "contract" || stage === "lost" ? (
                          <button
                            type="button"
                            aria-label={`Свернуть колонку ${STAGE_LABEL[stage]}`}
                            title="Свернуть"
                            className="grid h-11 w-11 place-items-center border border-line text-[13px] md:h-7 md:w-7 leading-none text-secondary hover:bg-canvas"
                            style={{ borderRadius: 2 }}
                            onClick={() => toggleStage(stage)}
                          >
                            ‹
                          </button>
                        ) : null}
                      </div>
                      <div className="flex min-h-24 flex-col gap-1.5">
                        {items.length === 0 ? <p className="text-[12px] text-muted">Пусто</p> : null}
                        {items.map((lead) => (
                          <LeadCard
                            key={lead.id}
                            lead={lead}
                            projectName={projectById(state, lead.projectId)?.name ?? "—"}
                            managerName={employeeById(state, lead.managerId)?.fullName ?? "—"}
                            today={state.today}
                            canEdit={can.edit}
                            onMove={(next) => void run(actions.moveLead(lead.id, next))}
                            onEdit={() => setEditing(lead)}
                            onDelete={() => void run(actions.deleteLead(lead.id))}
                            dragging={dragId === lead.id}
                            onDragStart={() => setDragId(lead.id)}
                            onDragEnd={() => {
                              setDragId(null);
                              setOverStage(null);
                            }}
                          />
                        ))}
                      </div>
                    </Panel>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <ReminderTable
              leads={visible.filter((lead) => lead.nextFollowupAt)}
              state={state}
              canEdit={can.edit}
              exportName={can.export ? "leads" : undefined}
              onMove={(id, stage) => void run(actions.moveLead(id, stage))}
            />
          )}
        </>
      )}
      <LeadModal
        key={editing?.id ?? "new"}
        open={open || Boolean(editing)}
        lead={editingLead}
        stage={presetStage}
        onClose={() => {
          setOpen(false);
          setEditing(null);
        }}
        onCreated={(name, phone, stage) => {
          if (stage !== "new") pending.current = { name, phone, stage };
        }}
      />
    </div>
  );
}

function isClosedLead(lead: Lead) {
  return lead.stage === "contract" || lead.stage === "lost";
}

function isOverdue(lead: Lead, today: string) {
  return !isClosedLead(lead) && Boolean(lead.nextFollowupAt && lead.nextFollowupAt.slice(0, 10) < today);
}

function matchLead(lead: Lead, filter: LeadFilter, today: string, mineId: string) {
  if (filter === "overdue") return isOverdue(lead, today);
  if (filter === "today") return Boolean(lead.nextFollowupAt && lead.nextFollowupAt.slice(0, 10) <= today);
  if (filter === "waiting") return lead.waiting;
  if (filter === "mine") return Boolean(mineId) && lead.managerId === mineId;
  return true;
}

function FilterButton({ active, children, onClick, title }: { active: boolean; children: React.ReactNode; onClick: () => void; title?: string }) {
  return (
    <Button variant={active ? "primary" : "secondary"} onClick={onClick} title={title}>
      {children}
    </Button>
  );
}

function LeadCard({
  lead,
  projectName,
  managerName,
  today,
  canEdit,
  onMove,
  onEdit,
  onDelete,
  dragging,
  onDragStart,
  onDragEnd,
}: {
  lead: Lead;
  projectName: string;
  managerName: string;
  today: string;
  canEdit: boolean;
  onMove: (stage: LeadStage) => void;
  onEdit: () => void;
  onDelete: () => void;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const note = lead.notes.at(-1)?.text ?? "";
  const [confirmDelete, setConfirmDelete] = useState(false);
  const closed = lead.stage === "contract" || lead.stage === "lost";
  const followupDue = Boolean(lead.nextFollowupAt && lead.nextFollowupAt.slice(0, 10) <= today && !closed);
  const tone = lead.stage === "contract" ? "done" : lead.stage === "lost" ? "lost" : followupDue ? "overdue" : "none";
  return (
    <article
      draggable={canEdit}
      onDragStart={(event) => {
        event.dataTransfer.setData("text/plain", lead.id);
        event.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      data-tone={tone}
      data-dragging={dragging}
      className="task-card cursor-grab active:cursor-grabbing"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="task-chip" data-tone={SOURCE_TONE[lead.source]}>
          {SOURCE_LABEL[lead.source]}
        </span>
        <span className="task-chip num text-ink" data-tone="budget">
          {formatMoney(lead.budget, lead.budgetCurrency)}
        </span>
      </div>
      <div className="mt-2 truncate text-[13px] font-medium leading-5 text-ink" title={lead.clientName}>
        {lead.clientName}
      </div>
      <div className="mt-2 flex items-center gap-1.5 text-[12px] text-secondary">
        <Building2 size={12} className="shrink-0 text-muted" aria-hidden />
        <span className="min-w-0 truncate">
          {lead.roomsLabel} · {projectName}
        </span>
        {lead.nextFollowupAt ? (
          <span className="task-chip num ml-auto shrink-0" data-tone={followupDue ? "overdue" : "date"}>
            <CalendarDays size={11} aria-hidden />
            {formatDate(lead.nextFollowupAt)}
          </span>
        ) : null}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <a href={telHref(lead.phone)} className="task-chip num" data-tone="link">
          <Phone size={11} aria-hidden />
          {lead.phone}
        </a>
        <a href={whatsappHref(lead.phone)} target="_blank" rel="noreferrer" className="task-chip" data-tone="link">
          <MessageCircle size={11} aria-hidden />
          WhatsApp
        </a>
      </div>
      {note ? (
        <div className="mt-2 truncate text-[12px] leading-4 text-secondary" title={lead.notes.at(-1)?.text}>
          {note}
        </div>
      ) : null}
      <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-line pt-2">
        <span className="flex min-w-0 items-center gap-1.5 text-[12px] text-secondary">
          <User size={12} className="shrink-0 text-muted" aria-hidden />
          <span className="truncate" title={managerName}>
            {managerName}
          </span>
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {canEdit ? (
            confirmDelete ? (
              <>
                <button
                  type="button"
                  className="h-6 border border-bad bg-bad-bg px-1.5 text-[11px] font-medium text-bad-ink"
                  style={{ borderRadius: 2 }}
                  onClick={() => {
                    setConfirmDelete(false);
                    onDelete();
                  }}
                >
                  Удалить
                </button>
                <button
                  type="button"
                  className="h-6 border border-line px-1.5 text-[11px] text-secondary hover:bg-canvas"
                  style={{ borderRadius: 2 }}
                  onClick={() => setConfirmDelete(false)}
                >
                  Нет
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  aria-label="Редактировать лид"
                  title="Редактировать"
                  className="grid h-6 w-6 place-items-center border border-line text-secondary hover:bg-canvas hover:text-ink"
                  style={{ borderRadius: 2 }}
                  onClick={onEdit}
                >
                  <Pencil size={12} aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label="Удалить лид"
                  title="Удалить"
                  className="grid h-6 w-6 place-items-center border border-line text-secondary hover:border-bad hover:bg-bad-bg hover:text-bad-ink"
                  style={{ borderRadius: 2 }}
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 size={12} aria-hidden />
                </button>
              </>
            )
          ) : null}
          <div className="w-[96px]">
            <Select
              size="sm"
              aria-label="Перевести лид"
              value={lead.stage}
              disabled={!canEdit}
              onChange={(event) => onMove(event.target.value as LeadStage)}
              className="h-6 w-full text-[11px]"
            >
              {LEAD_STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {STAGE_LABEL[stage]}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>
    </article>
  );
}

function ReminderTable({
  leads,
  state,
  canEdit,
  exportName,
  onMove,
}: {
  leads: Lead[];
  state: ReturnType<typeof useDemo>;
  canEdit: boolean;
  exportName?: string;
  onMove: (id: string, stage: LeadStage) => void;
}) {
  const rows = [...leads].sort((a, b) => (a.nextFollowupAt ?? "").localeCompare(b.nextFollowupAt ?? ""));
  const columns: DataColumn<Lead>[] = [
    {
      id: "when",
      header: "Когда",
      numeric: true,
      sortValue: (lead) => lead.nextFollowupAt ?? "",
      cell: (lead) => (lead.nextFollowupAt ? formatDate(lead.nextFollowupAt) : "—"),
    },
    { id: "name", header: "ФИО", sortValue: (lead) => lead.clientName, cell: (lead) => lead.clientName },
    { id: "phone", header: "Телефон", sortValue: (lead) => lead.phone, cell: (lead) => <PhoneActions phone={lead.phone} /> },
    {
      id: "project",
      header: "ЖК",
      sortValue: (lead) => projectById(state, lead.projectId)?.name ?? "",
      cell: (lead) => projectById(state, lead.projectId)?.name ?? "—",
    },
    { id: "rooms", header: "Комнаты", sortValue: (lead) => lead.roomsLabel, cell: (lead) => lead.roomsLabel },
    {
      id: "budget",
      header: "Бюджет",
      numeric: true,
      sortValue: (lead) => lead.budget,
      cell: (lead) => formatMoney(lead.budget, lead.budgetCurrency),
    },
    {
      id: "manager",
      header: "Менеджер",
      sortValue: (lead) => employeeById(state, lead.managerId)?.fullName ?? "",
      cell: (lead) => employeeById(state, lead.managerId)?.fullName ?? "—",
    },
    {
      id: "note",
      header: "Заметка",
      cell: (lead) => {
        const text = lead.notes.at(-1)?.text ?? "—";
        return (
          <span className="block max-w-[240px] truncate" title={text}>
            {text}
          </span>
        );
      },
    },
    {
      id: "stage",
      header: "Этап",
      cell: (lead) => (
        <SelectField aria-label="Перевести лид" value={lead.stage} disabled={!canEdit} onChange={(event) => onMove(lead.id, event.target.value as LeadStage)}>
          {LEAD_STAGES.map((stage) => (
            <option key={stage} value={stage}>
              {STAGE_LABEL[stage]}
            </option>
          ))}
        </SelectField>
      ),
    },
  ];
  return <DataTable exportName={exportName} rows={rows} columns={columns} getRowId={(lead) => lead.id} empty="Нет напоминаний" />;
}

function LeadModal({
  open,
  stage,
  lead,
  onClose,
  onCreated,
}: {
  open: boolean;
  stage: LeadStage;
  lead?: Lead | null;
  onClose: () => void;
  onCreated: (name: string, phone: string, stage: LeadStage) => void;
}) {
  const state = useDemo();
  const actions = useDemoActions();
  const live = useDataMode() === "live";
  const [name, setName] = useState(lead?.clientName ?? "");
  const [phone, setPhone] = useState(lead?.phone ?? "");
  const [source, setSource] = useState<LeadSource>(lead?.source ?? "instagram");
  const [projectId, setProjectId] = useState(lead?.projectId ?? state.projects[0]?.id ?? "");
  const [roomsLabel, setRoomsLabel] = useState(lead?.roomsLabel ?? "2 ком.");
  const [budget, setBudget] = useState(lead ? String(lead.budget) : "");
  const [managerId, setManagerId] = useState(
    lead?.managerId
      ?? state.users.find((user) => user.id === state.sessionUserId)?.employeeId
      ?? state.employees.find((employee) => employee.status === "active")?.id
      ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [nextFollowup, setNextFollowup] = useState(lead?.nextFollowupAt?.slice(0, 10) ?? "");
  const [waiting, setWaiting] = useState(lead?.waiting ?? true);
  const [noteText, setNoteText] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteError, setNoteError] = useState("");

  function close() {
    setError("");
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const amount = Number(budget.trim().replace(/\s/g, "").replace(",", "."));
    if (!name.trim() || !phone.trim() || !projectId || !managerId || budget.trim() === "" || !Number.isFinite(amount) || amount < 0) {
      setError("Заполните имя, телефон, ЖК, бюджет и менеджера");
      return;
    }
    setSaving(true);
    const input = {
      clientName: name.trim(),
      phone: phone.trim(),
      source,
      projectId,
      roomsLabel,
      budget: amount,
      managerId,
    };
    const result = lead ? await actions.updateLead(lead.id, input) : await actions.addLead(input);
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    if (!lead) {
      onCreated(name.trim(), phone.trim(), stage);
      setName("");
      setPhone("");
      setBudget("");
    }
    setError("");
    onClose();
  }

  async function logContact() {
    if (!lead || noteBusy) return;
    const text = noteText.trim();
    if (!text) {
      setNoteError("Напишите, что обсудили");
      return;
    }
    setNoteBusy(true);
    setNoteError("");
    const result = await addLeadContactNote(lead.id, { text, nextFollowupAt: nextFollowup || null, waiting });
    setNoteBusy(false);
    if (!result.ok) {
      setNoteError(result.reason);
      return;
    }
    setNoteText("");
  }

  const followupChoices = [
    { label: "Сегодня", value: state.today },
    { label: "Завтра", value: shiftDays(state.today, 1) },
    { label: "+3 дня", value: shiftDays(state.today, 3) },
    { label: "+7 дней", value: shiftDays(state.today, 7) },
  ];

  return (
    <Modal
      open={open}
      title={lead ? "Редактировать лид" : stage === "new" ? "Новый лид" : `Новый лид · ${STAGE_LABEL[stage]}`}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Отмена</Button>
          <Button variant="primary" type="submit" form="add-lead" disabled={saving}>
            {saving ? "Сохраняю…" : "Сохранить"}
          </Button>
        </>
      }
    >
      <form id="add-lead" className="grid grid-cols-2 gap-2" onSubmit={submit}>
        <TextField className="col-span-2" label="ФИО" value={name} onChange={(event) => setName(event.target.value)} />
        <TextField className="col-span-2" label="Телефон" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+992 90 000 00 00" />
        <SelectField label="Источник" value={source} onChange={(event) => setSource(event.target.value as LeadSource)}>
          {(Object.keys(SOURCE_LABEL) as LeadSource[]).map((item) => (
            <option key={item} value={item}>
              {SOURCE_LABEL[item]}
            </option>
          ))}
        </SelectField>
        <SelectField label="ЖК" value={projectId} onChange={(event) => setProjectId(event.target.value)}>
          {state.projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Комнаты" value={roomsLabel} onChange={(event) => setRoomsLabel(event.target.value)}>
          {["1 ком.", "2 ком.", "3 ком.", "Коммерция", "Пентхаус"].map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </SelectField>
        <NumberField label="Бюджет, USD" value={budget} onChange={(event) => setBudget(event.target.value)} />
        <SelectField className="col-span-2" label="Менеджер" value={managerId} onChange={(event) => setManagerId(event.target.value)}>
          {state.employees
            .filter((employee) => employee.status === "active")
            .map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.fullName}
              </option>
            ))}
        </SelectField>
        {error ? (
          <p className="col-span-2 border border-bad bg-bad-bg px-2 py-1.5 text-[13px] text-bad-ink" style={{ borderRadius: 2 }} role="alert">
            {error}
          </p>
        ) : null}
      </form>
      {live && lead ? (
        <section className="mt-5 border-t border-line pt-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-[13px] font-semibold text-ink">История контактов</h3>
            <span className="num text-[11px] text-muted">{lead.notes.length}</span>
          </div>
          <p className="mt-1 text-[12px] leading-4 text-secondary">
            Следующий контакт: {lead.nextFollowupAt ? formatDate(lead.nextFollowupAt) : "не назначен"}
            {lead.waiting ? " · ждёт ответа" : ""}
          </p>
          <div className="mt-2 max-h-48 overflow-y-auto overscroll-contain border-y border-line">
            {lead.notes.length === 0 ? (
              <p className="px-1 py-3 text-[12px] text-muted">Пока нет записей.</p>
            ) : (
              lead.notes.map((note, index) => (
                <div key={`${note.at}-${index}`} className="border-b border-line px-1 py-2 last:border-b-0">
                  <div className="flex items-center justify-between gap-2 text-[11px] leading-4 text-muted">
                    <span className="truncate">{note.author}</span>
                    <span className="num shrink-0">{formatDateTime(note.at)}</span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[12px] leading-5 text-ink">{note.text}</p>
                </div>
              ))
            )}
          </div>
          <div className="mt-3 grid gap-2">
            <TextArea
              label="Что обсудили"
              value={noteText}
              onChange={(event) => setNoteText(event.target.value)}
              placeholder="Звонок, показ, вопросы по рассрочке…"
              maxLength={2000}
              rows={3}
            />
            <div className="flex flex-wrap items-end gap-2">
              <TextField className="w-44" type="date" label="Следующий контакт" value={nextFollowup} onChange={(event) => setNextFollowup(event.target.value)} />
              <div className="flex flex-wrap gap-1.5 pb-1.5">
                {followupChoices.map((choice) => (
                  <button
                    key={choice.label}
                    type="button"
                    onClick={() => setNextFollowup(choice.value)}
                    className={`h-7 border px-2 text-[11px] ${nextFollowup === choice.value ? "border-navy bg-tint text-ink" : "border-line text-secondary hover:bg-canvas"}`}
                    style={{ borderRadius: 2 }}
                  >
                    {choice.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setNextFollowup("")}
                  className={`h-7 border px-2 text-[11px] ${!nextFollowup ? "border-navy bg-tint text-ink" : "border-line text-secondary hover:bg-canvas"}`}
                  style={{ borderRadius: 2 }}
                >
                  Без даты
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[12px] text-secondary">
                <Switch checked={waiting} onChange={setWaiting} aria-label="Ждёт ответа клиента" />
                Ждёт ответа клиента
              </span>
              <Button variant="secondary" type="button" disabled={noteBusy || !noteText.trim()} onClick={() => void logContact()}>
                {noteBusy ? "Записываю…" : "Записать контакт"}
              </Button>
            </div>
            {noteError ? (
              <p className="border border-bad bg-bad-bg px-2 py-1.5 text-[12px] text-bad-ink" style={{ borderRadius: 2 }} role="alert">
                {noteError}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}
    </Modal>
  );
}
