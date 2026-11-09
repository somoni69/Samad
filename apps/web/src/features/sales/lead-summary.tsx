"use client";

import { employeeById, formatDate, type Lead, type LeadSource, type LeadStage } from "@wedom/shared";
import { Button, Panel } from "@wedom/ui";
import { useDemo } from "@/lib/use-demo";
import { LEAD_STAGES, SOURCE_LABEL, SOURCE_TONE, STAGE_LABEL, STAGE_MARK } from "./labels";

const pct = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0);
const isActive = (lead: Lead) => lead.stage !== "contract" && lead.stage !== "lost";
const isOverdue = (lead: Lead, today: string) =>
  isActive(lead) && Boolean(lead.nextFollowupAt && lead.nextFollowupAt.slice(0, 10) < today);

export function LeadSummary({ onShowOverdue, onOpenLead }: { onShowOverdue: () => void; onOpenLead: (lead: Lead) => void }) {
  const state = useDemo();
  const leads = state.leads;
  const today = state.today;
  const total = leads.length;
  const active = leads.filter(isActive);
  const overdue = active.filter((lead) => isOverdue(lead, today)).sort((a, b) => (a.nextFollowupAt ?? "").localeCompare(b.nextFollowupAt ?? ""));
  const dueToday = active.filter((lead) => lead.nextFollowupAt?.slice(0, 10) === today).length;
  const noDate = active.filter((lead) => !lead.nextFollowupAt).length;
  const stageCounts = Object.fromEntries(LEAD_STAGES.map((stage) => [stage, leads.filter((lead) => lead.stage === stage).length])) as Record<LeadStage, number>;
  const contracted = stageCounts.contract;
  const sources = (Object.keys(SOURCE_LABEL) as LeadSource[])
    .map((source) => {
      const rows = leads.filter((lead) => lead.source === source);
      return { source, total: rows.length, won: rows.filter((lead) => lead.stage === "contract").length };
    })
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total);
  const managers = [...new Set(leads.map((lead) => lead.managerId))]
    .map((id) => {
      const rows = leads.filter((lead) => lead.managerId === id);
      return {
        id,
        name: employeeById(state, id)?.fullName ?? "—",
        active: rows.filter(isActive).length,
        overdue: rows.filter((lead) => isOverdue(lead, today)).length,
        won: rows.filter((lead) => lead.stage === "contract").length,
      };
    })
    .sort((a, b) => b.active - a.active || b.won - a.won);

  if (total === 0) {
    return (
      <Panel className="px-4 py-8 text-center">
        <p className="text-[13px] text-secondary">В воронке пока нет лидов. Создайте первый лид — сводка появится здесь.</p>
      </Panel>
    );
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-1 border-y border-line px-1 py-2 text-[12px] text-secondary">
        <span>
          В работе <span className="num font-medium text-ink">{active.length}</span>
        </span>
        <span>
          Сегодня <span className="num font-medium text-ink">{dueToday}</span>
        </span>
        <span>
          Без даты <span className="num font-medium text-ink">{noDate}</span>
        </span>
        <span>
          Договор <span className="num font-medium text-ink">{contracted}</span>
          <span className="ml-1 text-muted">· {pct(contracted, total)}%</span>
        </span>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel className="p-4 lg:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[13px] font-medium text-ink">Воронка</h3>
            <span className="text-[11px] text-muted">Доля — от всех лидов.</span>
          </div>
          <div className="mt-3 flex h-2 overflow-hidden border border-line bg-canvas" aria-hidden>
            {LEAD_STAGES.map((stage) =>
              stageCounts[stage] > 0 ? (
                <span
                  key={stage}
                  className="h-full"
                  style={{ width: `${(stageCounts[stage] / total) * 100}%`, background: STAGE_MARK[stage] }}
                  title={`${STAGE_LABEL[stage]}: ${stageCounts[stage]}`}
                />
              ) : null,
            )}
          </div>
          <div className="mt-3 grid gap-1">
            <div className="grid grid-cols-[minmax(0,1fr)_2.5rem_3.5rem] items-center gap-2 text-[10px] leading-4 text-muted">
              <span>Этап</span>
              <span className="text-right">Лидов</span>
              <span className="text-right">Доля</span>
            </div>
            {LEAD_STAGES.map((stage) => {
              const count = stageCounts[stage];
              return (
                <div key={stage} className="grid grid-cols-[minmax(0,1fr)_2.5rem_3.5rem] items-center gap-2 text-[12px] leading-5">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="h-1.5 w-1.5 shrink-0" style={{ background: STAGE_MARK[stage] }} aria-hidden />
                    <span className="truncate text-ink">{STAGE_LABEL[stage]}</span>
                  </span>
                  <span className="num text-right text-ink">{count}</span>
                  <span className="num text-right text-muted">{pct(count, total)}%</span>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel className="p-4">
          <h3 className="text-[13px] font-medium text-ink">Источники</h3>
          <p className="mt-1 text-[11px] text-muted">Лиды источника и доля на этапе «Договор».</p>
          <div className="mt-3 grid gap-1.5">
            <div className="grid grid-cols-[minmax(0,1fr)_2.5rem_3.5rem] items-center gap-2 text-[10px] leading-4 text-muted">
              <span>Источник</span>
              <span className="text-right">Лидов</span>
              <span className="text-right">Договор</span>
            </div>
            {sources.map((row) => (
              <div key={row.source} className="grid grid-cols-[minmax(0,1fr)_2.5rem_3.5rem] items-center gap-2">
                <span className="task-chip w-fit max-w-full truncate" data-tone={SOURCE_TONE[row.source]}>
                  {SOURCE_LABEL[row.source]}
                </span>
                <span className="num text-right text-[12px] text-ink">{row.total}</span>
                <span className="num text-right text-[12px] text-muted">{pct(row.won, row.total)}%</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="p-4">
          <h3 className="text-[13px] font-medium text-ink">Менеджеры</h3>
          <p className="mt-1 text-[11px] text-muted">Активные лиды, просроченные контакты и лиды на договоре.</p>
          <div className="mt-3 grid gap-1.5">
            <div className="grid grid-cols-[minmax(0,1fr)_2.5rem_2.5rem_2.5rem] items-center gap-2 text-[10px] leading-4 text-muted">
              <span>Менеджер</span>
              <span className="text-right">В работе</span>
              <span className="text-right">Просроч.</span>
              <span className="text-right">Договор</span>
            </div>
            {managers.map((row) => (
              <div key={row.id} className="grid grid-cols-[minmax(0,1fr)_2.5rem_2.5rem_2.5rem] items-center gap-2 text-[12px] leading-5">
                <span className="truncate text-ink" title={row.name}>{row.name}</span>
                <span className="num text-right text-ink">{row.active}</span>
                <span className={`num text-right ${row.overdue > 0 ? "text-bad-ink" : "text-muted"}`}>{row.overdue}</span>
                <span className="num text-right text-ink">{row.won}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="p-4 lg:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-medium text-ink">Просроченные контакты</h3>
              <p className="mt-1 text-[11px] text-muted">Следующий контакт был раньше сегодняшнего дня.</p>
            </div>
            {overdue.length > 0 ? (
              <Button variant="secondary" onClick={onShowOverdue}>
                Показать все · {overdue.length}
              </Button>
            ) : null}
          </div>
          {overdue.length === 0 ? (
            <p className="mt-3 text-[13px] text-secondary">Просроченных контактов нет.</p>
          ) : (
            <div className="mt-3 grid gap-1">
              {overdue.slice(0, 5).map((lead) => (
                <button
                  key={lead.id}
                  type="button"
                  onClick={() => onOpenLead(lead)}
                  className="grid grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,0.8fr)] items-center gap-2 border border-line bg-surface px-2 py-1.5 text-left text-[12px] transition-colors hover:bg-canvas"
                  style={{ borderRadius: "var(--r-ctl)" }}
                >
                  <span className="num text-bad-ink">{formatDate(lead.nextFollowupAt ?? "")}</span>
                  <span className="min-w-0 truncate text-ink">{lead.clientName}</span>
                  <span className="min-w-0 truncate text-right text-muted">{employeeById(state, lead.managerId)?.fullName ?? "—"}</span>
                </button>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
