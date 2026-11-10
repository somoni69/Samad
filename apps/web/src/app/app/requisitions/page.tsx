"use client";

import { useState, type FormEvent } from "react";
import {
  formatDate,
  formatMoney,
  formatQty,
  projectById,
  sum2,
  type DemoState,
  type RequisitionStatus,
  type RequisitionType,
} from "@wedom/shared";
import { ActionMenu, Badge, Button, DataTable, Modal, NumberField, PageHeader, Panel, SelectField, Tabs, TextField, type BadgeTone, type DataColumn, type MenuItem } from "@wedom/ui";
import { escapeHtml, openPrint } from "@/features/print/open-print";
import { run } from "@/lib/action-feedback";
import { formatStatAmount, formatStatInt, usePublishHeaderStats } from "@/lib/header-stats";
import { useCan } from "@/lib/permissions";
import { useFindTerm } from "@/lib/find-param";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { useReveal } from "@/lib/use-reveal";

const TYPE_LABEL: Record<RequisitionType, string> = {
  writeoff: "Списание",
  transfer: "Перемещение",
  purchase: "Закупка",
};

const STATUS_LABEL: Record<RequisitionStatus, string> = {
  open: "В работе",
  issued: "Отпущено",
  cancelled: "Отменено",
};

const STATUS_TONE: Record<RequisitionStatus, BadgeTone> = {
  open: "reserved",
  issued: "sold",
  cancelled: "neutral",
};

function parseDecimal(value: string) {
  const parsed = Number(value.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

type Requisition = DemoState["requisitions"][number];

export default function RequisitionsPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const can = useCan("requisitions");
  const findTerm = useFindTerm();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Requisition | null>(null);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const detailRef = useReveal<HTMLDivElement>(selectedId);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [panelError, setPanelError] = useState("");
  const [error, setError] = useState("");
  const [type, setType] = useState<RequisitionType>("writeoff");
  const [fromProjectId, setFromProjectId] = useState(state.projects[0]?.id ?? "");
  const [toLabel, setToLabel] = useState("");
  const [material, setMaterial] = useState("");
  const [unit, setUnit] = useState("");
  const [quantity, setQuantity] = useState("");

  const selected = state.requisitions.find((row) => row.id === selectedId) ?? state.requisitions[0] ?? null;
  const visibleRequisitions = tab === "all" ? state.requisitions : state.requisitions.filter((row) => row.status === tab);
  // A cancelled request never left the shelf, so its priced amount stays out of the register totals.
  const activeRequisitions = visibleRequisitions.filter((row) => row.status !== "cancelled");

  usePublishHeaderStats(
    [
      { label: "Кол-во", value: formatStatInt(visibleRequisitions.length) },
      { label: "USD", value: formatStatAmount(sum2(activeRequisitions.map((row) => row.amountUsd))), tone: "success" },
      { label: "TJS", value: formatStatAmount(sum2(activeRequisitions.map((row) => row.amountTjs))), tone: "info" },
    ],
    "requisitions",
  );

  function printRequisition(row: (typeof state.requisitions)[number]) {
    const fromName = projectById(state, row.fromProjectId)?.name ?? "—";
    const body = row.lines
      .map(
        (line, index) =>
          `<tr><td class="num">${index + 1}</td><td>${escapeHtml(line.material)}</td><td>${escapeHtml(line.unit)}</td><td class="num right">${escapeHtml(formatQty(line.quantity))}</td></tr>`,
      )
      .join("");
    openPrint(
      row.number,
      `<h1>${escapeHtml(row.number)}</h1><p>Дата: ${escapeHtml(formatDate(row.date))}<br>Тип: ${escapeHtml(TYPE_LABEL[row.type])}<br>Откуда: ${escapeHtml(fromName)}<br>Куда: ${escapeHtml(row.toLabel)}</p><table><thead><tr><th>N</th><th>Материал</th><th>Ед.</th><th class="right">Кол-во</th></tr></thead><tbody>${body}</tbody></table>`,
      { kind: "requisition", id: row.id },
    );
  }

  function rowMenu(row: (typeof state.requisitions)[number]) {
    const items: MenuItem[] = [];
    if (row.status === "open" && can.edit) {
      items.push({
        label: "Отменить",
        onSelect: () => {
          void run(actions.cancelRequisition(row.id));
        },
      });
    }
    if (can.export) items.push({ label: "Печать", onSelect: () => printRequisition(row) });
    if (!items.length) return null;
    // Нажатие по строке выбирает заявку и открывает её панель; меню выбор не меняет.
    return (
      <span onClick={(event) => event.stopPropagation()}>
        <ActionMenu items={items} className="h-11 px-2 text-[12px] md:h-7" />
      </span>
    );
  }

  const columns: DataColumn<(typeof state.requisitions)[number]>[] = [
    {
      id: "number",
      header: "N", hideByDefault: true,
      cell: (row) => (
        <div className="py-1 leading-4">
          <div>{row.number}</div>
          <div className="max-w-[280px] truncate text-[12px] text-secondary">
            {row.lines.map((line) => `${line.material} ${formatQty(line.quantity)} ${line.unit}`).join(" · ")}
          </div>
        </div>
      ),
      sortValue: (row) => row.number,
    },
    {
      id: "date",
      header: "Дата",
      cell: (row) => <span className="num">{formatDate(row.date)}</span>,
      sortValue: (row) => row.date,
    },
    {
      id: "type",
      header: "Тип",
      cell: (row) => TYPE_LABEL[row.type],
      sortValue: (row) => TYPE_LABEL[row.type],
    },
    {
      id: "from",
      header: "Откуда",
      cell: (row) => projectById(state, row.fromProjectId)?.name ?? "—",
      sortValue: (row) => projectById(state, row.fromProjectId)?.name ?? "",
    },
    {
      id: "to",
      header: "Куда",
      cell: (row) => row.toLabel,
      sortValue: (row) => row.toLabel,
    },
    {
      id: "usd",
      header: "Сумма USD",
      numeric: true,
      cell: (row) => <span className="num whitespace-nowrap">{formatMoney(row.amountUsd, "USD")}</span>,
      sortValue: (row) => row.amountUsd,
    },
    {
      id: "tjs",
      header: "Сумма TJS",
      numeric: true,
      cell: (row) => <span className="num whitespace-nowrap">{formatMoney(row.amountTjs, "TJS")}</span>,
      sortValue: (row) => row.amountTjs,
    },
    {
      id: "author",
      header: "Создал", hideByDefault: true,
      cell: (row) => row.createdBy,
      sortValue: (row) => row.createdBy,
    },
    {
      id: "issuer",
      header: "Отпустил", hideByDefault: true,
      cell: (row) => row.issuedBy ?? "—",
      sortValue: (row) => row.issuedBy ?? "",
    },
    {
      id: "status",
      header: "Статус", card: "value",
      cell: (row) => (
        <div className="flex items-center gap-2">
          <Badge tone={STATUS_TONE[row.status]}>{STATUS_LABEL[row.status]}</Badge>
          {/* В строке на виду одно действие по делу — «Отпустить»; «Отменить» и «Печать» (она есть и в панели ниже) — в меню. */}
          {row.status === "open" && can.edit ? (
            <Button
              onClick={async (event) => {
                event.stopPropagation();
                await run(actions.issueRequisition(row.id));
              }}
            >
              Отпустить
            </Button>
          ) : null}
          {rowMenu(row)}
        </div>
      ),
      sortValue: (row) => STATUS_LABEL[row.status],
    },
  ];

  function openCreate() {
    setEditing(null);
    setType("writeoff");
    setFromProjectId(state.projects[0]?.id ?? "");
    setToLabel("");
    setMaterial("");
    setUnit("");
    setQuantity("");
    setError("");
    setOpen(true);
  }

  function openEdit(row: Requisition) {
    const line = row.lines[0];
    setEditing(row);
    setType(row.type);
    setFromProjectId(row.fromProjectId);
    setToLabel(row.toLabel);
    setMaterial(line?.material ?? "");
    setUnit(line?.unit ?? "");
    setQuantity(line ? String(line.quantity) : "");
    setError("");
    setOpen(true);
  }

  function closeModal() {
    setOpen(false);
    setEditing(null);
    setError("");
  }

  async function removeSelected() {
    if (!selected) return;
    const result = await actions.deleteRequisition(selected.id);
    setConfirmDelete(false);
    if (!result.ok) {
      setPanelError(result.reason);
      return;
    }
    setPanelError("");
    setSelectedId(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const qty = parseDecimal(quantity);
    if (!fromProjectId || !toLabel.trim() || !material.trim() || !unit.trim() || !(qty > 0)) {
      setError("Укажите объект, куда, материал, единицу и количество больше нуля.");
      return;
    }
    setSaving(true);
    const input = {
      type,
      fromProjectId,
      toLabel: toLabel.trim(),
      material: material.trim(),
      unit: unit.trim(),
      quantity: qty,
    };
    const result = editing ? await actions.updateRequisition(editing.id, input) : await actions.addRequisition(input);
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    setSelectedId(editing?.id ?? actions.getState().requisitions[0]?.id ?? null);
    setToLabel("");
    setMaterial("");
    setUnit("");
    setQuantity("");
    setError("");
    setEditing(null);
    setOpen(false);
  }

  return (
    <>
      <PageHeader
        title="Заявки на склад"
        actions={
          can.create ? (
            <Button variant="primary" onClick={openCreate}>
              + Заявка
            </Button>
          ) : null
        }
      />
      <Tabs
        variant="segmented"
        label="Статус заявки"
        tabs={[
          { id: "open", label: "Новые", count: state.requisitions.filter((row) => row.status === "open").length },
          { id: "issued", label: "Отпущено", count: state.requisitions.filter((row) => row.status === "issued").length },
          { id: "cancelled", label: "Отменённые", count: state.requisitions.filter((row) => row.status === "cancelled").length },
          { id: "all", label: "Все", count: state.requisitions.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      <DataTable compactTools exportName={can.export ? "requisitions" : undefined} initialQuery={findTerm}
        rows={tab === "all" ? state.requisitions : state.requisitions.filter((row) => row.status === tab)}
        columns={columns}
        getRowId={(row) => row.id}
        onRowClick={(row) => {
          setSelectedId(row.id);
          setConfirmDelete(false);
          setPanelError("");
        }}
        empty="Нет заявок"
      />
      {selected ? (
        <div ref={detailRef} className="scroll-mb-4">
        <Panel className="mt-3 px-3 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-[13px] font-medium text-ink">
              Строки {selected.number}
              <span className="ml-2 font-normal text-secondary">{TYPE_LABEL[selected.type]}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selected.status === "open" && can.edit ? (
                <>
                  <Button onClick={() => openEdit(selected)}>Изменить</Button>
                  {confirmDelete ? (
                    <>
                      <Button variant="danger" onClick={removeSelected}>
                        Удалить
                      </Button>
                      <Button onClick={() => setConfirmDelete(false)}>Нет</Button>
                    </>
                  ) : (
                    <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                      Удалить
                    </Button>
                  )}
                </>
              ) : null}
              {can.export ? <Button onClick={() => printRequisition(selected)}>Печать</Button> : null}
            </div>
          </div>
          {panelError ? (
            <p className="mt-2 border border-bad bg-bad-bg px-2 py-1.5 text-[13px] text-bad-ink" style={{ borderRadius: "var(--r-ctl)" }} role="alert">
              {panelError}
            </p>
          ) : null}
          <ul className="mt-2 flex flex-col gap-1">
            {selected.lines.map((line, index) => (
              <li key={`${selected.id}-${index}`} className="flex items-baseline justify-between gap-3 text-[13px] text-ink">
                <span>{line.material}</span>
                <span className="num">
                  {formatQty(line.quantity)} {line.unit}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        </div>
      ) : null}
      <Modal
        open={open}
        title={editing ? `Изменить ${editing.number}` : "Заявка на склад"}
        onClose={closeModal}
        footer={
          <>
            <Button onClick={closeModal}>Отмена</Button>
            <Button type="submit" form="new-requisition" variant="primary" disabled={saving}>
              {saving ? "Сохраняю…" : editing ? "Сохранить" : "Создать"}
            </Button>
          </>
        }
      >
        <form id="new-requisition" className="grid grid-cols-2 gap-3" onSubmit={submit}>
          <SelectField label="Тип" value={type} onChange={(event) => setType(event.target.value as RequisitionType)}>
            <option value="writeoff">Списание</option>
            <option value="transfer">Перемещение</option>
            <option value="purchase">Закупка</option>
          </SelectField>
          <SelectField label="Откуда" value={fromProjectId} onChange={(event) => setFromProjectId(event.target.value)}>
            {state.projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </SelectField>
          <TextField className="col-span-2" label="Куда" value={toLabel} onChange={(event) => setToLabel(event.target.value)} placeholder="Блок А, кладка 5 этаж" autoComplete="off" />
          <TextField className="col-span-2" label="Материал" value={material} onChange={(event) => setMaterial(event.target.value)} placeholder="Цемент М400" autoComplete="off" />
          <TextField label="Ед." value={unit} onChange={(event) => setUnit(event.target.value)} placeholder="мешок" list="requisition-units" autoComplete="off" />
          <NumberField label="Кол-во" value={quantity} onChange={(event) => setQuantity(event.target.value)} autoComplete="off" />
          <datalist id="requisition-units">
            <option value="т" />
            <option value="м³" />
            <option value="шт" />
            <option value="мешок" />
            <option value="м" />
          </datalist>
          {error ? <p className="col-span-2 text-[12px] text-bad-ink" role="alert">{error}</p> : null}
        </form>
      </Modal>
    </>
  );
}
