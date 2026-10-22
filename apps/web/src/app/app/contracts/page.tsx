"use client";

import { useMemo, useState } from "react";
import {
  blockById,
  clientById,
  contractFacts,
  employeeById,
  formatDate,
  formatMoney,
  projectById,
  unitById,
  type Contract,
  type ContractFacts,
} from "@wedom/shared";
import { Badge, Button, DataTable, FilterBar, Modal, PageHeader, SelectField, Tabs, TextField, type BadgeTone, type DataColumn } from "@wedom/ui";
import { useCan } from "@/lib/permissions";
import { formatStatAmount, formatStatInt, usePublishHeaderStats } from "@/lib/header-stats";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { escapeHtml, openPrint } from "@/features/print/open-print";
import { Money } from "@/features/finance/display";
import { ContractDialog } from "@/features/sales/contract-dialog";
import { CATEGORY_LABEL, CONTRACT_LABEL } from "@/features/sales/labels";
import { PhoneActions } from "@/features/sales/phone-actions";

type ContractRow = {
  id: string;
  contract: Contract;
  facts: ContractFacts;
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
  const canTask = useCan("today").create;
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("all");
  const [currency, setCurrency] = useState("");
  const [manager, setManager] = useState("");
  const actions = useDemoActions();
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
  const visibleRows = rows.filter((row) => (tab === "all" || tabOf(row) === tab) && (!currency || row.contract.currency === currency) && (!manager || row.managerName === manager));
  const managers = [...new Set(rows.map((row) => row.managerName).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru"));
  const count = (id: string) => rows.filter((row) => id === "all" || tabOf(row) === id).length;

  const contractStats = useMemo(() => {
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
      total += row.contract.totalAmount;
      paid += row.facts.paid;
      deviation += row.facts.deviation;
      remaining += row.facts.remaining;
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
      { label: "Сумма дог.", value: formatStatAmount(total) },
      { label: "Выручка", value: formatStatAmount(paid), tone: "success" as const },
      { label: "ПОД", value: `${pod.toFixed(1).replace(".", ",")}%`, tone: "info" as const },
      {
        label: "Откл.",
        value: formatStatAmount(deviation),
        tone: (deviation < -0.01 ? "danger" : deviation > 0.01 ? "success" : "default") as "danger" | "success" | "default",
      },
      {
        label: "Ср. дн. проср.",
        value: avgOverdue > 0 ? formatStatInt(avgOverdue) : "-",
        tone: (avgOverdue > 0 ? "danger" : "default") as "danger" | "default",
      },
      { label: "Остаток", value: formatStatAmount(remaining) },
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
      sortValue: (row) => row.contract.status,
      cell: (row) => (
        <div className="flex flex-col items-start gap-1">
          <Badge tone={statusTone(row)}>{statusLabel(row)}</Badge>
          <span className="num text-[12px]">{row.contract.number}</span>
        </div>
      ),
    },
    { id: "project", header: "ЖК", sortValue: (row) => row.projectName, cell: (row) => row.projectName || "—" },
    { id: "block", header: "Блок", sortValue: (row) => row.blockName, cell: (row) => row.blockName || "—" },
    { id: "entrance", header: "Подъезд", numeric: true, sortValue: (row) => row.entrance ?? 0, cell: (row) => row.entrance ?? "—" },
    { id: "floor", header: "Этаж", numeric: true, sortValue: (row) => row.floor ?? 0, cell: (row) => row.floor ?? "—" },
    { id: "category", header: "Тип помещения", sortValue: (row) => row.category, cell: (row) => row.category || "—" },
    { id: "number", header: "№", numeric: true, sortValue: (row) => row.unitNumber, cell: (row) => row.unitNumber || "—" },
    { id: "name", header: "ФИО", sortValue: (row) => row.clientName, cell: (row) => row.clientName || "—" },
    { id: "phone", header: "Телефон", sortValue: (row) => row.phone, cell: (row) => <PhoneActions phone={row.phone} /> },
    { id: "manager", header: "Менеджер", sortValue: (row) => row.managerName, cell: (row) => row.managerName || "—" },
    { id: "currency", header: "Валюта", sortValue: (row) => row.contract.currency, cell: (row) => row.contract.currency },
    moneyColumn("total", "Сумма договора", (row) => row.contract.totalAmount),
    {
      id: "pod",
      header: "ПОД",
      numeric: true,
      sortValue: (row) => row.facts.paidPercent,
      cell: (row) => <span className="num">{row.facts.paidPercent.toLocaleString("ru-RU", { maximumFractionDigits: 1 })}%</span>,
    },
    moneyColumn("paid", "Выплачено", (row) => row.facts.paid),
    moneyColumn("down", "Первоначальный взнос", (row) => row.contract.downPayment),
    moneyColumn("deviation", "ОТКЛ.", (row) => row.facts.deviation),
    {
      id: "debt",
      header: "Долг",
      numeric: true,
      sortValue: (row) => row.facts.overdue,
      cell: (row) =>
        row.facts.overdue > 0 ? (
          <Badge tone="overdue">
            <span className="num">{formatMoney(row.facts.overdue, row.contract.currency)}</span>
          </Badge>
        ) : (
          formatMoney(0, row.contract.currency)
        ),
    },
    {
      id: "daysOverdue",
      header: "ДН.ПР.",
      numeric: true,
      sortValue: (row) => row.facts.daysOverdue,
      cell: (row) => (row.facts.daysOverdue > 0 ? <Badge tone="overdue">{row.facts.daysOverdue}</Badge> : <span className="text-muted">0</span>),
    },
    moneyColumn("next", "К оплате", (row) => row.facts.nextAmount),
    moneyColumn("left", "Остаток", (row) => row.facts.remaining),
    {
      id: "note",
      header: "Заметка",
      width: "120px",
      cell: (row) =>
        canTask ? (
          <Button
            variant="secondary"
            className="h-11 px-2 md:h-7"
            onClick={(event) => {
              event.stopPropagation();
              setNoteText("");
              setNoteError("");
              setNoteFor(row);
            }}
          >
            Создать заметку
          </Button>
        ) : null,
    },
    {
      id: "print",
      header: "Печать",
      width: "104px",
      cell: (row) =>
        can.export ? (
          <Button
            variant="secondary"
            className="h-11 px-2 md:h-7"
            onClick={(event) => {
              event.stopPropagation();
              printContract(row);
            }}
          >
            Печать
          </Button>
        ) : null,
    },
  ];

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
      <PageHeader title="Договоры" description="Сумма, выплаты и график. Строка открывает платежи по договору." />
      <Tabs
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
      <FilterBar>
        <TextField className="w-80" label="Поиск" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ФИО, телефон, договор, помещение" />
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
      </FilterBar>
      <DataTable search={false} exportName={can.export ? "contracts" : undefined} rows={visibleRows} columns={columns} getRowId={(row) => row.id} empty="Нет договоров" onRowClick={(row) => setSelectedId(row.id)} />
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
          <p className="mt-2 border border-bad bg-bad-bg px-2 py-1.5 text-[13px] text-bad-ink" style={{ borderRadius: 2 }} role="alert">
            {noteError}
          </p>
        ) : null}
      </Modal>
      <ContractDialog contractId={selectedId} onClose={() => setSelectedId(null)} />
    </div>
  );
}

function moneyColumn(id: string, header: string, read: (row: ContractRow) => number): DataColumn<ContractRow> {
  return {
    id,
    header,
    numeric: true,
    sortValue: (row) => read(row),
    cell: (row) => <Money value={read(row)} currency={row.contract.currency} />,
    footer: (items) => {
      const currencies = new Set(items.map((row) => row.contract.currency));
      if (currencies.size !== 1) return items.length ? "по валютам" : "";
      const [only] = [...currencies];
      return formatMoney(items.reduce((sum, row) => sum + read(row), 0), only);
    },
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
