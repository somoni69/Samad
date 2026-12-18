"use client";

import { useCallback, useMemo, useState, type FormEvent } from "react";
import {
  findStockRow,
  formatDate,
  formatMoney,
  formatQty,
  projectById,
  transferDestination,
  type AppState,
  type RequisitionStatus,
  type RequisitionType,
} from "@wedom/shared";
import { Alert, ActionMenu, Badge, Button, DataTable, Modal, NumberField, PageHeader, Panel, SelectField, Tabs, TextField, focusFirstInvalid, type BadgeTone, type DataColumn, type MenuItem } from "@wedom/ui";
import { escapeHtml, openPrint } from "@/features/print/open-print";
import { run } from "@/lib/action-feedback";
import { useCan } from "@/lib/permissions";
import { useFindTerm } from "@/lib/find-param";
import { useAppState, useActions } from "@/lib/app-state";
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

type Requisition = AppState["requisitions"][number];
type FieldKey = "from" | "to" | "material" | "unit" | "quantity";

export default function RequisitionsPage() {
  const state = useAppState();
  const actions = useActions();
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
  // Списание — самый частый тип, поэтому по умолчанию «Откуда» — первый ЖК, на складе которого что-то есть.
  const stockedProjectId = () => state.projects.find((project) => state.stocks.some((row) => row.projectId === project.id))?.id ?? state.projects[0]?.id ?? "";
  const [fromProjectId, setFromProjectId] = useState(stockedProjectId);
  const [toLabel, setToLabel] = useState("");
  const [material, setMaterial] = useState("");
  const [unit, setUnit] = useState("");
  const [quantity, setQuantity] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const clearField = (key: FieldKey) => setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  // Списание и перемещение берут материал со склада ЖК «Откуда»: он выбирается из остатков, единица — та, в которой
  // склад его ведёт. Закупка — новый материал: название и единица вводятся, подсказки — материалы компании.
  const takesStock = type !== "purchase";
  const fromStock = useMemo(
    () => state.stocks.filter((row) => row.projectId === fromProjectId).sort((a, b) => a.material.localeCompare(b.material, "ru")),
    [state.stocks, fromProjectId],
  );
  const picked = takesStock ? findStockRow(fromStock, fromProjectId, material) : null;
  const destinations = state.projects.filter((row) => row.id !== fromProjectId);
  const destinationName = transferDestination(destinations, toLabel)?.name ?? "";
  const knownMaterials = useMemo(() => [...new Set(state.stocks.map((row) => row.material))].sort((a, b) => a.localeCompare(b, "ru")), [state.stocks]);
  const qtyValue = parseDecimal(quantity);
  const quantityHint = picked
    ? qtyValue > picked.quantity + 0.0005
      ? `Больше остатка (${formatQty(picked.quantity)} ${picked.unit}): отпустить можно после прихода`
      : `На складе ${formatQty(picked.quantity)} ${picked.unit}`
    : undefined;

  // Панель деталей — только у записи, видимой в таблице (вкладка и поиск): иначе она показывала отфильтрованную заявку.
  const [visibleIds, setVisibleIds] = useState<string[] | null>(null);
  const onVisibleRows = useCallback((rows: { id: string }[]) => setVisibleIds(rows.map((row) => row.id)), []);
  const visibleRows = visibleIds ? state.requisitions.filter((row) => visibleIds.includes(row.id)) : state.requisitions;
  const selected = visibleRows.find((row) => row.id === selectedId) ?? visibleRows[0] ?? null;

  function printRequisition(row: (typeof state.requisitions)[number]) {
    const fromName = projectById(state, row.fromProjectId)?.name ?? "—";
    const body = row.lines
      .map(
        (line, index) =>
          `<tr><td class="num">${index + 1}</td><td>${escapeHtml(line.material)}</td><td>${escapeHtml(line.unit)}</td><td class="num right">${escapeHtml(formatQty(line.quantity))}</td></tr>`,
      )
      .join("");
    // Статус на бумаге: отменённая заявка печаталась так же, как действующая.
    const statusText = row.status === "issued" ? "Отпущена" : row.status === "cancelled" ? "Отменена" : "Открыта, не отпущена";
    openPrint(
      `Заявка ${row.number}`,
      `<h1>Заявка на склад ${escapeHtml(row.number)}</h1><p>Организация: ${escapeHtml(state.tenant.name)}<br>Дата: ${escapeHtml(formatDate(row.date))}<br>Тип: ${escapeHtml(TYPE_LABEL[row.type])}<br>Откуда: ${escapeHtml(fromName)}<br>Куда: ${escapeHtml(row.toLabel)}<br>Статус: ${escapeHtml(statusText)}</p><table><thead><tr><th>N</th><th>Материал</th><th>Ед.</th><th class="right">Кол-во</th></tr></thead><tbody>${body}</tbody></table>`,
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

  function changeType(next: RequisitionType) {
    // «Куда» у перемещения — другой ЖК, у списания и закупки — участок: прежний текст в другом виде ничего не значит.
    if ((next === "transfer") !== (type === "transfer")) setToLabel("");
    setType(next);
    setFieldErrors({});
  }

  function changeFrom(next: string) {
    setFromProjectId(next);
    if (takesStock && !findStockRow(state.stocks, next, material)) {
      setMaterial("");
      setUnit("");
    }
    if (type === "transfer" && transferDestination(state.projects, toLabel)?.id === next) setToLabel("");
    setFieldErrors({});
  }

  function pickMaterial(value: string) {
    const row = findStockRow(fromStock, fromProjectId, value);
    setMaterial(row?.material ?? value);
    setUnit(row?.unit ?? "");
    clearField("material");
    clearField("unit");
  }

  /** Закупка известного материала подставляет его единицу, если своя ещё не набрана. */
  function typeMaterial(value: string) {
    setMaterial(value);
    clearField("material");
    if (unit.trim()) return;
    const row = state.stocks.find((item) => item.material === value.trim());
    if (row) {
      setUnit(row.unit);
      clearField("unit");
    }
  }

  function openCreate() {
    setEditing(null);
    setType("writeoff");
    setFromProjectId(stockedProjectId());
    setToLabel("");
    setMaterial("");
    setUnit("");
    setQuantity("");
    setError("");
    setFieldErrors({});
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
    setFieldErrors({});
    setOpen(true);
  }

  function closeModal() {
    setOpen(false);
    setEditing(null);
    setError("");
    setFieldErrors({});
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
    const found: Partial<Record<FieldKey, string>> = {};
    if (!fromProjectId) found.from = "Выберите ЖК";
    if (type === "transfer") {
      if (!destinationName) found.to = "Выберите ЖК, куда везти";
    } else if (!toLabel.trim()) {
      found.to = type === "purchase" ? "Укажите, для чего закупка" : "Укажите, куда идёт материал";
    }
    if (takesStock && !picked) found.material = fromStock.length ? "Выберите материал со склада" : "На складе этого ЖК пусто: выберите другой ЖК или тип «Закупка»";
    if (!takesStock && !material.trim()) found.material = "Укажите материал";
    if (!takesStock && !unit.trim()) found.unit = "Укажите единицу";
    if (!(qty > 0)) found.quantity = quantity.trim() === "" ? "Укажите количество" : "Количество — число больше нуля";
    setFieldErrors(found);
    if (Object.keys(found).length > 0) {
      setError("");
      focusFirstInvalid();
      return;
    }
    setSaving(true);
    const input = {
      type,
      fromProjectId,
      toLabel: type === "transfer" ? destinationName : toLabel.trim(),
      material: picked ? picked.material : material.trim(),
      unit: picked ? picked.unit : unit.trim(),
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
    setFieldErrors({});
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
          { id: "open", label: "В работе", count: state.requisitions.filter((row) => row.status === "open").length },
          { id: "issued", label: "Отпущено", count: state.requisitions.filter((row) => row.status === "issued").length },
          { id: "cancelled", label: "Отменённые", count: state.requisitions.filter((row) => row.status === "cancelled").length },
          { id: "all", label: "Все", count: state.requisitions.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      <DataTable search compactTools exportName={can.export ? "requisitions" : undefined} initialQuery={findTerm}
        rows={tab === "all" ? state.requisitions : state.requisitions.filter((row) => row.status === tab)}
        columns={columns}
        getRowId={(row) => row.id}
        onVisibleRowsChange={onVisibleRows}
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
            <Alert className="mt-2">
              {panelError}
            </Alert>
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
        <form id="new-requisition" className="grid grid-cols-2 gap-3" onSubmit={submit} noValidate>
          <SelectField label="Тип" value={type} onChange={(event) => changeType(event.target.value as RequisitionType)}>
            <option value="writeoff">Списание</option>
            <option value="transfer">Перемещение</option>
            <option value="purchase">Закупка</option>
          </SelectField>
          <SelectField label={type === "purchase" ? "Для ЖК" : "Откуда"} value={fromProjectId} error={fieldErrors.from} onChange={(event) => changeFrom(event.target.value)}>
            {state.projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </SelectField>
          {type === "transfer" ? (
            <SelectField
              className="col-span-2"
              label="Куда"
              value={destinationName}
              placeholder={destinations.length ? "Выберите ЖК" : "Другого ЖК нет"}
              disabled={destinations.length === 0}
              error={fieldErrors.to}
              hint="Материал придёт на склад этого ЖК по той же средней цене"
              onChange={(event) => {
                setToLabel(event.target.value);
                clearField("to");
              }}
            >
              {destinations.map((project) => (
                <option key={project.id} value={project.name}>
                  {project.name}
                </option>
              ))}
            </SelectField>
          ) : (
            <TextField
              className="col-span-2"
              label={type === "purchase" ? "Для чего" : "Куда"}
              value={toLabel}
              error={fieldErrors.to}
              onChange={(event) => {
                setToLabel(event.target.value);
                clearField("to");
              }}
              placeholder={type === "purchase" ? "Котлован, блок А" : "Блок А, кладка 5 этаж"}
              autoComplete="off"
            />
          )}
          {takesStock ? (
            <SelectField
              className="col-span-2"
              label="Материал"
              value={picked?.material ?? ""}
              placeholder={fromStock.length ? "Выберите материал" : "На складе этого ЖК пусто"}
              disabled={fromStock.length === 0}
              error={fieldErrors.material}
              onChange={(event) => pickMaterial(event.target.value)}
            >
              {fromStock.map((row) => (
                <option key={row.id} value={row.material}>
                  {row.material} · {formatQty(row.quantity)} {row.unit}
                </option>
              ))}
            </SelectField>
          ) : (
            <TextField
              className="col-span-2"
              label="Материал"
              value={material}
              error={fieldErrors.material}
              onChange={(event) => typeMaterial(event.target.value)}
              placeholder="Цемент М400"
              list="requisition-materials"
              autoComplete="off"
            />
          )}
          <TextField
            label="Ед."
            value={takesStock ? picked?.unit ?? "" : unit}
            readOnly={takesStock}
            tabIndex={takesStock ? -1 : undefined}
            error={fieldErrors.unit}
            onChange={(event) => {
              setUnit(event.target.value);
              clearField("unit");
            }}
            placeholder={takesStock ? "" : "мешок"}
            list={takesStock ? undefined : "requisition-units"}
            autoComplete="off"
          />
          <NumberField
            label="Кол-во"
            value={quantity}
            error={fieldErrors.quantity}
            hint={quantityHint}
            onChange={(event) => {
              setQuantity(event.target.value);
              clearField("quantity");
            }}
            autoComplete="off"
          />
          <datalist id="requisition-units">
            <option value="т" />
            <option value="м³" />
            <option value="шт" />
            <option value="мешок" />
            <option value="м" />
          </datalist>
          <datalist id="requisition-materials">
            {knownMaterials.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          {error ? (
            <Alert className="col-span-2">
              {error}
            </Alert>
          ) : null}
        </form>
      </Modal>
    </>
  );
}
