"use client";

import { useMemo, useState } from "react";
import {
  add2,
  blockById,
  clientById,
  contractFacts,
  employeeById,
  formatDate,
  formatMoney,
  moneyBasis,
  projectById,
  unitById,
  type Contract,
  type ContractFacts,
} from "@wedom/shared";
import { Badge, Button, DataTable, Filters, Modal, PageHeader, SelectField, Tabs, TextField, type BadgeTone, type DataColumn } from "@wedom/ui";
import { useCan } from "@/lib/permissions";
import { useJumpApply } from "@/lib/find-param";
import { formatStatAmount, formatStatInt, usePublishHeaderStats } from "@/lib/header-stats";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { escapeHtml, openPrint } from "@/features/print/open-print";
import { Money } from "@/features/finance/display";
import { ContractDialog } from "@/features/sales/contract-dialog";
import { CATEGORY_LABEL, CONTRACT_LABEL } from "@/features/sales/labels";

type ContractRow = {
  id: string;
  contract: Contract;
  facts: ContractFacts;
  projectId: string;
  blockId: string;
  projectName: string;
  blockName: string;
  entrance: number | null;
  floor: number | null;
  category: string;
  unitNumber: string;
  clientName: string;
  phone: string;
  managerName: string;
};

export default function ContractsPage() {
  const state = useDemo();
  const can = useCan("contracts");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("all");
  const [currency, setCurrency] = useState("");
  const [manager, setManager] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [blockFilter, setBlockFilter] = useState("");
  const actions = useDemoActions();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Переход из палитры приносит термин в поле поиска, а попадание в договор сразу раскрывает карточку договора.
  useJumpApply((jump) => {
    if (jump.find) setSearch(jump.find);
    if (jump.cardId) setSelectedId(jump.cardId);
  });
  const [noteFor, setNoteFor] = useState<ContractRow | null>(null);
  const [noteText, setNoteText] = useState("");
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteError, setNoteError] = useState("");
  const needle = search.trim().toLocaleLowerCase("ru");

  const rows = useMemo<ContractRow[]>(() => {
    return state.contracts
      .map((contract) => {
        const unit = unitById(state, contract.unitId);
        const block = blockById(state, unit?.blockId);
        const project = projectById(state, unit?.projectId);
        const client = clientById(state, contract.clientId);
        const manager = employeeById(state, contract.managerId);
        return {
          id: contract.id,
          contract,
          facts: contractFacts(state, contract, state.today),
          projectId: project?.id ?? "",
          blockId: block?.id ?? "",
          projectName: project?.name ?? "",
          blockName: block?.name ?? "",
          entrance: unit?.entrance ?? null,
          floor: unit?.floor ?? null,
          category: unit ? CATEGORY_LABEL[unit.category] : "",
          unitNumber: unit?.unitNumber ?? "",
          clientName: client?.fullName ?? "",
          phone: client?.phone ?? "",
          managerName: manager?.fullName ?? "",
        };
      })
      .filter((row) => {
        if (!needle) return true;
        return `${row.contract.number} ${row.clientName} ${row.phone} ${row.unitNumber} ${row.projectName} ${row.blockName} ${row.managerName}`
          .toLocaleLowerCase("ru")
          .includes(needle);
      })
      .sort((a, b) => b.contract.signedDate.localeCompare(a.contract.signedDate) || a.contract.number.localeCompare(b.contract.number, "ru"));
  }, [state, needle]);

  const tabOf = (row: ContractRow) => (row.contract.status === "terminated" ? "terminated" : row.contract.status === "completed" ? "completed" : row.facts.overdue > 0 ? "overdue" : "active");
  const visibleRows = rows.filter(
    (row) =>
      (tab === "all" || tabOf(row) === tab) &&
      (!currency || row.contract.currency === currency) &&
      (!manager || row.managerName === manager) &&
      (!projectFilter || row.projectId === projectFilter) &&
      (!blockFilter || row.blockId === blockFilter),
  );
  const managers = [...new Set(rows.map((row) => row.managerName).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru"));
  const projectIdsWithContracts = new Set(state.contracts.map((contract) => unitById(state, contract.unitId)?.projectId).filter((id): id is string => Boolean(id)));
  const blockIdsWithContracts = new Set(state.contracts.map((contract) => unitById(state, contract.unitId)?.blockId).filter((id): id is string => Boolean(id)));
  const projects = state.projects.filter((project) => projectIdsWithContracts.has(project.id));
  const blocks = state.blocks.filter((block) => blockIdsWithContracts.has(block.id) && (!projectFilter || block.projectId === projectFilter));
  const count = (id: string) => rows.filter((row) => id === "all" || tabOf(row) === id).length;

  const contractStats = useMemo(() => {
    // Dollars and somoni never add into one number: the slice keeps its own currency, a mixed one prices into dollars.
    const { base, amount: toBase } = moneyBasis(state, visibleRows.map((row) => row.contract.currency));
    let area = 0;
    let total = 0;
    let paid = 0;
    let deviation = 0;
    let remaining = 0;
    let overdueDaysSum = 0;
    let overdueCount = 0;
    for (const row of visibleRows) {
      const unit = unitById(state, row.contract.unitId);
      area += unit?.areaSqm ?? 0;
      total = add2(total, toBase(row.contract.totalAmount, row.contract.currency));
      paid = add2(paid, toBase(row.facts.paid, row.contract.currency));
      deviation = add2(deviation, toBase(row.facts.deviation, row.contract.currency));
      remaining = add2(remaining, toBase(row.facts.remaining, row.contract.currency));
      if (row.facts.daysOverdue > 0) {
        overdueDaysSum += row.facts.daysOverdue;
        overdueCount += 1;
      }
    }
    const pod = total > 0 ? (paid / total) * 100 : 0;
    const avgOverdue = overdueCount > 0 ? Math.round(overdueDaysSum / overdueCount) : 0;
    return [
      { label: "Кол-во", value: formatStatInt(visibleRows.length) },
      { label: "Площадь", value: `${formatStatAmount(area)} м²` },
      { label: `Сумма дог., ${base}`, value: formatStatAmount(total) },
      { label: `Выручка, ${base}`, value: formatStatAmount(paid), tone: "success" as const },
      { label: "ПОД", value: `${pod.toFixed(1).replace(".", ",")}%`, tone: "info" as const },
      {
        label: `Откл., ${base}`,
        value: formatStatAmount(deviation),
        tone: (deviation < -0.01 ? "danger" : deviation > 0.01 ? "success" : "default") as "danger" | "success" | "default",
      },
      {
        label: "Ср. дн. проср.",
        value: avgOverdue > 0 ? formatStatInt(avgOverdue) : "-",
        tone: (avgOverdue > 0 ? "danger" : "default") as "danger" | "default",
      },
      { label: `Остаток, ${base}`, value: formatStatAmount(remaining) },
    ];
  }, [visibleRows, state]);

  usePublishHeaderStats(contractStats, "contracts");

  function printContract(row: ContractRow) {
    const currency = row.contract.currency;
    const facts = row.facts;
    const schedule = state.scheduleItems
      .filter((item) => item.contractId === row.contract.id)
      .sort((a, b) => a.installmentNumber - b.installmentNumber || a.dueDate.localeCompare(b.dueDate));
    const premise = [row.blockName, row.entrance != null ? `подъезд ${row.entrance}` : "", row.floor != null ? `этаж ${row.floor}` : "", row.category, row.unitNumber ? `№ ${row.unitNumber}` : ""]
      .filter(Boolean)
      .join(", ");
    const scheduleHtml = schedule.length
      ? schedule
          .map(
            (item) =>
              `<tr><td class="num">${escapeHtml(formatDate(item.dueDate))}</td><td class="num right">${escapeHtml(formatMoney(item.plannedAmount, currency))}</td><td class="num right">${escapeHtml(formatMoney(item.paidAmount, currency))}</td></tr>`,
          )
          .join("")
      : `<tr><td colspan="3">График не сформирован</td></tr>`;
    openPrint(
      `ДДУ ${row.contract.number}`,
      `<h1>Договор долевого участия</h1>
<table><tbody>
<tr><th>Номер</th><td class="num">${escapeHtml(row.contract.number)}</td></tr>
<tr><th>Дата</th><td class="num">${escapeHtml(formatDate(row.contract.signedDate))}</td></tr>
<tr><th>ФИО</th><td>${escapeHtml(row.clientName)}</td></tr>
<tr><th>Телефон</th><td class="num">${escapeHtml(row.phone)}</td></tr>
<tr><th>Объект</th><td>${escapeHtml(row.projectName)}</td></tr>
<tr><th>Помещение</th><td>${escapeHtml(premise)}</td></tr>
<tr><th>Сумма</th><td class="num right">${escapeHtml(formatMoney(row.contract.totalAmount, currency))}</td></tr>
<tr><th>Взнос</th><td class="num right">${escapeHtml(formatMoney(row.contract.downPayment, currency))}</td></tr>
<tr><th>Выплачено</th><td class="num right">${escapeHtml(formatMoney(facts.paid, currency))}</td></tr>
</tbody></table>
<table>
<thead><tr><th>Дата</th><th class="right">План</th><th class="right">Оплачено</th></tr></thead>
<tbody>${scheduleHtml}</tbody>
</table>`,
      { kind: "contract", id: row.contract.id },
    );
  }

  const columns: DataColumn<ContractRow>[] = [
    {
      id: "status",
      header: "Статус",
      card: "value",
      sortValue: (row) => row.contract.status,
      exportValue: (row) => [statusLabel(row), row.facts.daysOverdue > 0 ? `просрочка ${row.facts.daysOverdue} дн.` : ""].filter(Boolean).join(" · "),
      cell: (row) => (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <Badge tone={statusTone(row)}>{statusLabel(row)}</Badge>
          {row.facts.daysOverdue > 0 ? <span className="num text-[12px] text-bad-ink" title={`Просрочка ${row.facts.daysOverdue} дн.`}>{row.facts.daysOverdue} дн.</span> : null}
        </span>
      ),
    },
    { id: "number", header: "Договор", card: "detail", sortValue: (row) => row.contract.number, cell: (row) => <span className="num whitespace-nowrap">{row.contract.number}</span> },
    {
      id: "premise",
      header: "Помещение",
      card: "sub",
      sortValue: (row) => row.unitNumber,
      exportValue: (row) => [row.unitNumber ? `№ ${row.unitNumber}` : "", row.category].filter(Boolean).join(" · "),
      cell: (row) => (
        <span className="whitespace-nowrap">
          <span className="num">{row.unitNumber ? `№ ${row.unitNumber}` : "—"}</span>
          {row.category ? <span className="text-secondary"> · {row.category}</span> : null}
        </span>
      ),
    },
    { id: "project", header: "ЖК и блок", card: "detail", sortValue: (row) => row.projectName, cell: (row) => <span className="whitespace-nowrap">{[row.projectName, row.blockName].filter(Boolean).join(" · ") || "—"}</span> },
    { id: "name", header: "ФИО", pin: true, card: "title", sortValue: (row) => row.clientName, cell: (row) => row.clientName || "—" },
    // «Договора» в заголовке лишнее: весь экран — договоры; короткое имя экономит 45 px на ноутбучной ширине.
    moneyColumn("total", "Сумма", (row) => row.contract.totalAmount),
    {
      id: "paid",
      header: "Выплачено",
      card: "value",
      numeric: true,
      sortValue: (row) => row.facts.paid,
      exportValue: (row) => `${formatMoney(row.facts.paid, row.contract.currency)} · ${row.facts.paidPercent.toLocaleString("ru-RU", { maximumFractionDigits: 1 })}%`,
      cell: (row) => (
        <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="num text-[12px] text-muted">{row.facts.paidPercent.toLocaleString("ru-RU", { maximumFractionDigits: 1 })}%</span>
          <Money value={row.facts.paid} currency={row.contract.currency} />
        </span>
      ),
      footer: (items) => moneyFooter(items, (row) => row.facts.paid),
    },
    moneyColumn("left", "Остаток", (row) => row.facts.remaining),
  ];

  function openNote(row: ContractRow) {
    setNoteText("");
    setNoteError("");
    setNoteFor(row);
  }

  function closeNote() {
    setNoteFor(null);
    setNoteError("");
  }

  async function submitNote() {
    if (!noteFor || !noteText.trim() || noteSaving) return;
    setNoteSaving(true);
    const result = await actions.addTask({
      title: `${noteFor.contract.number} · ${noteFor.clientName}: ${noteText.trim()}`,
      category: "reminder",
      bucket: "today",
      phone: noteFor.phone || undefined,
    });
    setNoteSaving(false);
    if (!result.ok) {
      setNoteError(result.reason);
      return;
    }
    closeNote();
  }

  return (
    <div>
      <PageHeader title="Договоры" />
      <div className="page-controls">
      <Tabs
        variant="segmented"
        label="Статус договора"
        tabs={[
          { id: "all", label: "Все", count: count("all") },
          { id: "active", label: "В рассрочке", count: count("active") },
          { id: "overdue", label: "С просрочкой", count: count("overdue") },
          { id: "completed", label: "Полный расчёт", count: count("completed") },
          { id: "terminated", label: "Аннулированные", count: count("terminated") },
        ]}
        value={tab}
        onChange={setTab}
      />
      <Filters
        activeCount={(projectFilter ? 1 : 0) + (blockFilter ? 1 : 0) + (currency ? 1 : 0) + (manager ? 1 : 0)}
        onReset={() => {
          setProjectFilter("");
          setBlockFilter("");
          setCurrency("");
          setManager("");
        }}
        primary={<TextField className="w-full md:w-80" aria-label="Поиск" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ФИО, телефон, договор, помещение" />}
      >
        <SelectField
          label="ЖК"
          value={projectFilter}
          onChange={(event) => {
            const next = event.target.value;
            setProjectFilter(next);
            if (blockFilter && blockById(state, blockFilter)?.projectId !== next) setBlockFilter("");
          }}
        >
          <option value="">Все ЖК</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Блок" value={blockFilter} onChange={(event) => setBlockFilter(event.target.value)}>
          <option value="">Все блоки</option>
          {blocks.map((block) => {
            const projectName = projectById(state, block.projectId)?.name;
            return (
              <option key={block.id} value={block.id}>
                {projectFilter || !projectName ? block.name : `${projectName} · ${block.name}`}
              </option>
            );
          })}
        </SelectField>
        <SelectField label="Валюта" value={currency} onChange={(event) => setCurrency(event.target.value)}>
          <option value="">Все валюты</option>
          <option value="USD">USD</option>
          <option value="TJS">TJS</option>
        </SelectField>
        <SelectField label="Менеджер" value={manager} onChange={(event) => setManager(event.target.value)}>
          <option value="">Все менеджеры</option>
          {managers.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </SelectField>
      </Filters>
      </div>
      <DataTable compactTools search={false} exportName={can.export ? "contracts" : undefined} rows={visibleRows} columns={columns} getRowId={(row) => row.id} empty="Нет договоров" onRowClick={(row) => setSelectedId(row.id)} />
      <Modal
        open={Boolean(noteFor)}
        title={noteFor ? `Заметка по договору ${noteFor.contract.number}` : ""}
        onClose={closeNote}
        footer={
          <>
            <Button onClick={closeNote}>Отмена</Button>
            <Button variant="primary" disabled={!noteText.trim() || noteSaving} onClick={submitNote}>
              {noteSaving ? "Создаю…" : "Создать"}
            </Button>
          </>
        }
      >
        <p className="mb-2 text-[12px] text-muted">Заметка появится в задачах как напоминание на сегодня.</p>
        <TextField label="Текст заметки" value={noteText} onChange={(event) => setNoteText(event.target.value)} autoFocus />
        {noteError ? (
          <p className="mt-2 border border-bad bg-bad-bg px-2 py-1.5 text-[13px] text-bad-ink" style={{ borderRadius: "var(--r-ctl)" }} role="alert">
            {noteError}
          </p>
        ) : null}
      </Modal>
      <ContractDialog
        contractId={selectedId}
        onClose={() => setSelectedId(null)}
        onPrint={(id) => {
          const row = rows.find((item) => item.contract.id === id);
          if (row) printContract(row);
        }}
        onNote={(id) => {
          const row = rows.find((item) => item.contract.id === id);
          if (!row) return;
          setSelectedId(null);
          openNote(row);
        }}
      />
    </div>
  );
}

function moneyFooter(items: ContractRow[], read: (row: ContractRow) => number) {
  const currencies = new Set(items.map((row) => row.contract.currency));
  if (currencies.size !== 1) return items.length ? "по валютам" : "";
  const [only] = [...currencies];
  return formatMoney(items.reduce((sum, row) => sum + read(row), 0), only);
}

function moneyColumn(id: string, header: string, read: (row: ContractRow) => number): DataColumn<ContractRow> {
  return {
    id,
    header,
    numeric: true,
    sortValue: (row) => read(row),
    exportValue: (row) => formatMoney(read(row), row.contract.currency),
    cell: (row) => <Money value={read(row)} currency={row.contract.currency} />,
    footer: (items) => moneyFooter(items, read),
  };
}

function statusTone(row: ContractRow): BadgeTone {
  if (row.contract.status === "terminated" || row.facts.overdue > 0) return "overdue";
  if (row.contract.status === "completed") return "sold";
  return "installment";
}

function statusLabel(row: ContractRow) {
  if (row.contract.status === "terminated") return CONTRACT_LABEL.terminated;
  if (row.contract.status === "completed") return CONTRACT_LABEL.completed;
  if (row.facts.overdue > 0) return "Просрочен";
  return CONTRACT_LABEL.active;
}
