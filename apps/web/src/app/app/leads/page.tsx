"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  employeeById,
  formatDate,
  formatMoney,
  projectById,
  type Lead,
  type LeadSource,
  type LeadStage,
} from "@wedom/shared";
import { Button, DataTable, FilterBar, KpiGrid, Modal, NumberField, PageHeader, Panel, Select, SelectField, Tabs, TextField, type DataColumn } from "@wedom/ui";
import { run } from "@/lib/action-feedback";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { LEAD_STAGES, SOURCE_LABEL, STAGE_LABEL, STAGE_MARK } from "@/features/sales/labels";
import { CampaignsPanel, LinksPanel } from "@/features/sales/lead-tools";
import { PhoneActions } from "@/features/sales/phone-actions";

type LeadFilter = "all" | "waiting" | "mine" | "today";

export default function LeadsPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const can = useCan("leads");
  const pathname = usePathname();
  const base = pathname.startsWith("/demo") ? "/demo" : "/app";
  const [tab, setTab] = useState("funnel");
  const [filter, setFilter] = useState<LeadFilter>("all");
  const [open, setOpen] = useState(false);
  const [presetStage, setPresetStage] = useState<LeadStage>("new");
  const [collapsed, setCollapsed] = useState<LeadStage[]>(["contract", "lost"]);
  const pending = useRef<{ name: string; phone: string; stage: LeadStage } | null>(null);
  const [query, setQuery] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<LeadStage | null>(null);
  const waiting = state.leads.filter((lead) => lead.waiting).length;
  const reminders = state.leads.filter((lead) => lead.nextFollowupAt).length;
  const mineId = state.users.find((user) => user.id === state.sessionUserId)?.employeeId ?? "";
  const needle = query.trim().toLocaleLowerCase("ru");
  const visible = useMemo(
    () =>
      state.leads.filter(
        (lead) => matchLead(lead, filter, state.today, mineId) && (!needle || `${lead.clientName} ${lead.phone}`.toLocaleLowerCase("ru").includes(needle)),
      ),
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
  const toggleStage = (stage: LeadStage) => setCollapsed((list) => (list.includes(stage) ? list.filter((item) => item !== stage) : [...list, stage]));
  const countOf = (value: LeadFilter) => state.leads.filter((lead) => matchLead(lead, value, state.today, mineId)).length;
  const mineName = employeeById(state, mineId)?.fullName;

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
          { label: "Напоминания", value: String(reminders) },
        ]}
      />
      <Tabs
        tabs={[
          { id: "funnel", label: "Воронка" },
          { id: "clients", label: "Клиенты" },
          { id: "reminders", label: "Напоминания" },
          { id: "campaigns", label: "Рассылки" },
          { id: "links", label: "Ссылки" },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "campaigns" ? (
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
            className="mt-3 inline-flex h-8 items-center bg-navy px-3 text-[13px] font-medium text-white"
            style={{ borderRadius: 4 }}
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
                        style={{ borderRadius: 6, borderTop: `2px solid ${STAGE_MARK[stage]}` }}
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
                            style={{ borderRadius: 4 }}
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
                            style={{ borderRadius: 4 }}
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
                            canEdit={can.edit}
                            onMove={(next) => void run(actions.moveLead(lead.id, next))}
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
        open={open}
        stage={presetStage}
        onClose={() => setOpen(false)}
        onCreated={(name, phone, stage) => {
          if (stage !== "new") pending.current = { name, phone, stage };
        }}
      />
    </div>
  );
}

function matchLead(lead: Lead, filter: LeadFilter, today: string, mineId: string) {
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
  canEdit,
  onMove,
  dragging,
  onDragStart,
  onDragEnd,
}: {
  lead: Lead;
  projectName: string;
  managerName: string;
  canEdit: boolean;
  onMove: (stage: LeadStage) => void;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const note = lead.notes.at(-1)?.text ?? "—";
  const chip = "inline-flex h-5 items-center whitespace-nowrap border border-line bg-canvas px-1.5 text-[11px] text-secondary";
  return (
    <article
      draggable={canEdit}
      onDragStart={(event) => {
        event.dataTransfer.setData("text/plain", lead.id);
        event.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={`cursor-grab border border-line bg-surface p-2 transition-[opacity,border-color] duration-[120ms] hover:border-strong active:cursor-grabbing ${dragging ? "opacity-40" : ""}`}
      style={{ borderRadius: 6 }}
    >
      <h3 className="truncate text-[13px] font-medium leading-5 text-ink" title={lead.clientName}>
        {lead.clientName}
      </h3>
      <div className="mt-1 text-[12px]">
        <PhoneActions phone={lead.phone} wrap />
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        <span className={`${chip} num text-ink`} style={{ borderRadius: 4 }}>
          {formatMoney(lead.budget, lead.budgetCurrency)}
        </span>
        <span className={chip} style={{ borderRadius: 4 }}>
          {lead.roomsLabel}
        </span>
        <span className={chip} style={{ borderRadius: 4 }}>
          {SOURCE_LABEL[lead.source]}
        </span>
      </div>
      <div className="mt-1.5 flex items-start gap-2">
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className="flex min-h-9 min-w-0 flex-1 items-start gap-1 text-left text-[12px] leading-4 text-secondary transition-colors duration-[120ms] hover:text-ink md:min-h-0"
        >
          <span className={expanded ? "min-w-0" : "min-w-0 flex-1 truncate"}>{expanded ? note : `${managerName} · ${note}`}</span>
          <span aria-hidden className="shrink-0 text-muted">{expanded ? "−" : "+"}</span>
        </button>
        <Select
          size="sm"
          aria-label="Перевести лид"
          value={lead.stage}
          disabled={!canEdit}
          onChange={(event) => onMove(event.target.value as LeadStage)}
          className="h-9 w-[84px] shrink-0 px-1.5 text-[11px] md:h-6"
        >
          {LEAD_STAGES.map((stage) => (
            <option key={stage} value={stage}>
              {STAGE_LABEL[stage]}
            </option>
          ))}
        </Select>
      </div>
      {expanded ? (
        <dl className="mt-1 grid grid-cols-[64px_minmax(0,1fr)] gap-x-2 gap-y-0.5 border-t border-line pt-1.5 text-[12px]">
          <dt className="text-secondary">ЖК</dt>
          <dd>{projectName}</dd>
          <dt className="text-secondary">Менеджер</dt>
          <dd>{managerName}</dd>
        </dl>
      ) : null}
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

function LeadModal({ open, stage, onClose, onCreated }: { open: boolean; stage: LeadStage; onClose: () => void; onCreated: (name: string, phone: string, stage: LeadStage) => void }) {
  const state = useDemo();
  const actions = useDemoActions();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [source, setSource] = useState<LeadSource>("instagram");
  const [projectId, setProjectId] = useState(state.projects[0]?.id ?? "");
  const [roomsLabel, setRoomsLabel] = useState("2 ком.");
  const [budget, setBudget] = useState("");
  const [managerId, setManagerId] = useState(
    state.users.find((user) => user.id === state.sessionUserId)?.employeeId ?? state.employees.find((employee) => employee.status === "active")?.id ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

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
    const result = await actions.addLead({
      clientName: name.trim(),
      phone: phone.trim(),
      source,
      projectId,
      roomsLabel,
      budget: amount,
      managerId,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    onCreated(name.trim(), phone.trim(), stage);
    setName("");
    setPhone("");
    setBudget("");
    setError("");
    onClose();
  }

  return (
    <Modal
      open={open}
      title={stage === "new" ? "Новый лид" : `Новый лид · ${STAGE_LABEL[stage]}`}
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
          <p className="col-span-2 border border-[#B91C1C] bg-[#FEE2E2] px-2 py-1.5 text-[13px] text-[#7F1D1D]" style={{ borderRadius: 4 }} role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
