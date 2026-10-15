"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import {
  employeeById,
  formatDate,
  formatMoney,
  projectById,
  type Lead,
  type LeadSource,
  type LeadStage,
} from "@wedom/shared";
import { Button, DataTable, FilterBar, KpiGrid, Modal, NumberField, PageHeader, Panel, SelectField, Tabs, TextField, type DataColumn } from "@wedom/ui";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { LEAD_STAGES, SOURCE_LABEL, STAGE_LABEL, STAGE_MARK } from "@/features/sales/labels";
import { PhoneActions } from "@/features/sales/phone-actions";

const MINE_ID = "emp-m1";

type LeadFilter = "all" | "waiting" | "mine";

export default function LeadsPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const pathname = usePathname();
  const base = pathname.startsWith("/demo") ? "/demo" : "/app";
  const [tab, setTab] = useState("funnel");
  const [filter, setFilter] = useState<LeadFilter>("all");
  const [open, setOpen] = useState(false);
  const waiting = state.leads.filter((lead) => lead.waiting).length;
  const reminders = state.leads.filter((lead) => lead.nextFollowupAt).length;
  const visible = useMemo(() => state.leads.filter((lead) => matchLead(lead, filter)), [state.leads, filter]);
  const mineName = employeeById(state, MINE_ID)?.fullName;

  return (
    <div>
      <PageHeader
        title="Лиды"
        description="Воронка от новой заявки до договора. Напоминания — лиды с датой следующего контакта."
        actions={
          <Button variant="primary" onClick={() => setOpen(true)}>
            Новый лид
          </Button>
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
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "clients" ? (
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
              Все
            </FilterButton>
            <FilterButton active={filter === "waiting"} onClick={() => setFilter("waiting")}>
              Ждут ответа
            </FilterButton>
            <FilterButton active={filter === "mine"} onClick={() => setFilter("mine")} title={mineName}>
              Мои
            </FilterButton>
          </FilterBar>
          {tab === "funnel" ? (
            <div className="overflow-x-auto">
              <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(6, minmax(240px, 1fr))", minWidth: 1440 }}>
                {LEAD_STAGES.map((stage) => {
                  const items = visible.filter((lead) => lead.stage === stage);
                  return (
                    <Panel key={stage} className="min-w-[240px] p-2">
                      <div className="mb-2 h-0.5" style={{ background: STAGE_MARK[stage] }} />
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <h2 className="text-[13px] font-medium text-ink">{STAGE_LABEL[stage]}</h2>
                        <span className="num text-[12px] text-secondary">{items.length}</span>
                      </div>
                      <div className="flex min-h-24 flex-col gap-2">
                        {items.length === 0 ? <p className="text-[12px] text-muted">Пусто</p> : null}
                        {items.map((lead) => (
                          <LeadCard
                            key={lead.id}
                            lead={lead}
                            projectName={projectById(state, lead.projectId)?.name ?? "—"}
                            managerName={employeeById(state, lead.managerId)?.fullName ?? "—"}
                            onMove={(next) => actions.moveLead(lead.id, next)}
                          />
                        ))}
                      </div>
                    </Panel>
                  );
                })}
              </div>
            </div>
          ) : (
            <ReminderTable leads={visible.filter((lead) => lead.nextFollowupAt)} state={state} onMove={actions.moveLead} />
          )}
        </>
      )}
      <LeadModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function matchLead(lead: Lead, filter: LeadFilter) {
  if (filter === "waiting") return lead.waiting;
  if (filter === "mine") return lead.managerId === MINE_ID;
  return true;
}

function FilterButton({ active, children, onClick, title }: { active: boolean; children: string; onClick: () => void; title?: string }) {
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
  onMove,
}: {
  lead: Lead;
  projectName: string;
  managerName: string;
  onMove: (stage: LeadStage) => void;
}) {
  const note = lead.notes.at(-1)?.text ?? "—";
  return (
    <article className="border border-line bg-canvas p-2" style={{ borderRadius: 4 }}>
      <h3 className="text-[13px] font-medium text-ink">{lead.clientName}</h3>
      <div className="mt-1">
        <PhoneActions phone={lead.phone} wrap />
      </div>
      <dl className="mt-2 grid grid-cols-[72px_minmax(0,1fr)] gap-x-2 gap-y-1 text-[12px]">
        <dt className="text-secondary">Источник</dt>
        <dd>{SOURCE_LABEL[lead.source]}</dd>
        <dt className="text-secondary">ЖК</dt>
        <dd>{projectName}</dd>
        <dt className="text-secondary">Комнаты</dt>
        <dd>{lead.roomsLabel}</dd>
        <dt className="text-secondary">Бюджет</dt>
        <dd className="num">{formatMoney(lead.budget, lead.budgetCurrency)}</dd>
        <dt className="text-secondary">Менеджер</dt>
        <dd>{managerName}</dd>
      </dl>
      <p className="mt-2 text-[12px] leading-4 text-ink">{note}</p>
      <SelectField className="mt-2" label="Этап" aria-label="Перевести лид" value={lead.stage} onChange={(event) => onMove(event.target.value as LeadStage)}>
        {LEAD_STAGES.map((stage) => (
          <option key={stage} value={stage}>
            {STAGE_LABEL[stage]}
          </option>
        ))}
      </SelectField>
    </article>
  );
}

function ReminderTable({
  leads,
  state,
  onMove,
}: {
  leads: Lead[];
  state: ReturnType<typeof useDemo>;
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
        <SelectField aria-label="Перевести лид" value={lead.stage} onChange={(event) => onMove(lead.id, event.target.value as LeadStage)}>
          {LEAD_STAGES.map((stage) => (
            <option key={stage} value={stage}>
              {STAGE_LABEL[stage]}
            </option>
          ))}
        </SelectField>
      ),
    },
  ];
  return <DataTable rows={rows} columns={columns} getRowId={(lead) => lead.id} empty="Нет напоминаний" />;
}

function LeadModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const state = useDemo();
  const actions = useDemoActions();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [source, setSource] = useState<LeadSource>("instagram");
  const [projectId, setProjectId] = useState(state.projects[0]?.id ?? "");
  const [roomsLabel, setRoomsLabel] = useState("2 ком.");
  const [budget, setBudget] = useState("");
  const [managerId, setManagerId] = useState(MINE_ID);
  const [error, setError] = useState("");

  function close() {
    setError("");
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const amount = Number(budget.trim().replace(/\s/g, "").replace(",", "."));
    if (!name.trim() || !phone.trim() || !projectId || !managerId || budget.trim() === "" || !Number.isFinite(amount) || amount < 0) {
      setError("Заполните имя, телефон, ЖК, бюджет и менеджера");
      return;
    }
    actions.addLead({
      clientName: name.trim(),
      phone: phone.trim(),
      source,
      projectId,
      roomsLabel,
      budget: amount,
      managerId,
    });
    setName("");
    setPhone("");
    setBudget("");
    setError("");
    onClose();
  }

  return (
    <Modal
      open={open}
      title="Новый лид"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Отмена</Button>
          <Button variant="primary" type="submit" form="add-lead">
            Сохранить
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
