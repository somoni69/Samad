"use client";

import { useState, type FormEvent } from "react";
import { formatMoney, sub2, sum2, type Asset } from "@wedom/shared";
import { Button, DataTable, Modal, NumberField, PageHeader, SelectField, TextField, type DataColumn } from "@wedom/ui";
import { downloadCsv } from "@/features/finance/csv";
import { Money } from "@/features/finance/display";
import { dash } from "@/features/finance/labels";
import { employeeLabel, projectLabel } from "@/features/finance/lookup";
import { apiDelete, apiPatch, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
import { useCan } from "@/lib/permissions";
import { useFindTerm } from "@/lib/find-param";
import { formatStatAmount, formatStatInt, usePublishHeaderStats } from "@/lib/header-stats";
import { useDemo, useDemoActions } from "@/lib/use-demo";

interface AssetLine extends Asset {
  residual: number;
}

interface AssetDraft {
  name: string;
  inventoryNo: string;
  molId: string;
  location: string;
  projectId: string;
  bookValueTjs: string;
  depreciationTjs: string;
}

function parseDecimal(value: string) {
  const parsed = Number(value.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function blankAsset(molId: string, projectId: string): AssetDraft {
  return {
    name: "",
    inventoryNo: "",
    molId,
    location: "",
    projectId,
    bookValueTjs: "",
    depreciationTjs: "",
  };
}

export default function AssetsPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const can = useCan("assets");
  const live = useDataMode() === "live";
  const findTerm = useFindTerm();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [draft, setDraft] = useState<AssetDraft>(() => blankAsset(state.employees[0]?.id ?? "", state.projects[0]?.id ?? ""));

  const rows: AssetLine[] = state.assets
    .map((asset) => ({ ...asset, residual: sub2(asset.bookValueTjs, asset.depreciationTjs) }))
    .sort((a, b) => a.inventoryNo.localeCompare(b.inventoryNo, "ru", { numeric: true }));

  const residualTotal = sum2(rows.map((row) => row.residual));

  usePublishHeaderStats(
    [
      { label: "Позиций", value: formatStatInt(rows.length) },
      { label: "Баланс", value: formatStatAmount(sum2(rows.map((row) => row.bookValueTjs))), tone: "info" },
      { label: "Остаток", value: formatStatAmount(residualTotal), tone: "success" },
    ],
    "assets",
  );

  const bookPreview = draft.bookValueTjs.trim() ? parseDecimal(draft.bookValueTjs) : null;
  const wearPreview = draft.depreciationTjs.trim() ? parseDecimal(draft.depreciationTjs) : null;
  const residualPreview =
    bookPreview !== null && wearPreview !== null && Number.isFinite(bookPreview) && Number.isFinite(wearPreview)
      ? sub2(bookPreview, wearPreview)
      : null;

  function patchDraft(partial: Partial<AssetDraft>) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  const columns: DataColumn<AssetLine>[] = [
    { id: "name", header: "Наименование", sortValue: (row) => row.name, cell: (row) => row.name },
    {
      id: "inventory",
      header: "Инв. номер",
      width: "110px",
      sortValue: (row) => row.inventoryNo,
      cell: (row) => <span className="num">{row.inventoryNo}</span>,
    },
    {
      id: "mol",
      header: "МОЛ",
      sortValue: (row) => employeeLabel(state, row.molId),
      cell: (row) => dash(employeeLabel(state, row.molId)),
    },
    { id: "location", header: "Место", sortValue: (row) => row.location, cell: (row) => row.location },
    {
      id: "project",
      header: "Объект",
      sortValue: (row) => projectLabel(state, row.projectId),
      cell: (row) => dash(projectLabel(state, row.projectId)),
    },
    {
      id: "book",
      header: "Баланс",
      numeric: true,
      sortValue: (row) => row.bookValueTjs,
      footer: (items) => formatMoney(sum2(items.map((row) => row.bookValueTjs)), "TJS"),
      cell: (row) => <Money value={row.bookValueTjs} currency="TJS" />,
    },
    {
      id: "depreciation",
      header: "Износ",
      numeric: true,
      sortValue: (row) => row.depreciationTjs,
      footer: (items) => formatMoney(sum2(items.map((row) => row.depreciationTjs)), "TJS"),
      cell: (row) => <Money value={row.depreciationTjs} currency="TJS" />,
    },
    {
      id: "residual",
      header: "Остаток",
      numeric: true,
      sortValue: (row) => row.residual,
      footer: (items) => formatMoney(sum2(items.map((row) => row.residual)), "TJS"),
      cell: (row) => <Money value={row.residual} currency="TJS" />,
    },
  ];

  function exportCsv() {
    downloadCsv("имущество.csv", [
      ["Наименование", "Инв. номер", "МОЛ", "Место", "Объект", "Баланс", "Износ", "Остаток"],
      ...rows.map((row) => [
        row.name,
        row.inventoryNo,
        employeeLabel(state, row.molId),
        row.location,
        projectLabel(state, row.projectId),
        formatMoney(row.bookValueTjs, "TJS"),
        formatMoney(row.depreciationTjs, "TJS"),
        formatMoney(row.residual, "TJS"),
      ]),
    ]);
  }

  function closeModal() {
    setCreating(false);
    setFormError("");
  }

  async function submitAsset(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const bookValueTjs = parseDecimal(draft.bookValueTjs);
    const depreciationTjs = parseDecimal(draft.depreciationTjs);
    if (
      !draft.name.trim() ||
      !draft.inventoryNo.trim() ||
      !draft.molId ||
      !draft.location.trim() ||
      !draft.bookValueTjs.trim() ||
      !draft.depreciationTjs.trim() ||
      !(bookValueTjs >= 0) ||
      !(depreciationTjs >= 0)
    ) {
      setFormError("Укажите наименование, инвентарный номер, МОЛ, место, баланс и износ.");
      return;
    }
    setSaving(true);
    const result = await actions.addAsset({
      name: draft.name.trim(),
      inventoryNo: draft.inventoryNo.trim(),
      molId: draft.molId,
      location: draft.location.trim(),
      projectId: draft.projectId ? draft.projectId : null,
      bookValueTjs,
      depreciationTjs,
    });
    setSaving(false);
    if (!result.ok) {
      setFormError(result.reason);
      return;
    }
    setDraft(blankAsset(draft.molId, draft.projectId));
    setFormError("");
    setCreating(false);
  }

  return (
    <>
      <PageHeader
        title="Имущество"
        description={
          live && can.edit
            ? "Карточки основных средств. Остаток — балансовая стоимость минус износ, в сомони. Клик по строке открывает карточку для правки."
            : "Карточки основных средств. Остаток — балансовая стоимость минус износ, в сомони."
        }
        actions={
          <>
            {can.create ? (
              <Button variant="primary" onClick={() => setCreating(true)}>
                + Имущество
              </Button>
            ) : null}
            {can.export ? <Button onClick={exportCsv}>CSV</Button> : null}
          </>
        }
      />
      <DataTable
        initialQuery={findTerm}
        rows={rows}
        columns={columns}
        getRowId={(row) => row.id}
        empty="Нет имущества"
        onRowClick={live && can.edit ? (row) => setEditing(state.assets.find((asset) => asset.id === row.id) ?? null) : undefined}
      />
      {editing ? <EditAssetModal key={editing.id} asset={editing} onClose={() => setEditing(null)} /> : null}
      <Modal
        open={creating}
        title="Имущество"
        onClose={closeModal}
        footer={
          <>
            <Button onClick={closeModal}>Отмена</Button>
            <Button type="submit" form="add-asset" variant="primary" disabled={saving}>
              {saving ? "Добавляю…" : "Добавить"}
            </Button>
          </>
        }
      >
        <form id="add-asset" className="grid grid-cols-2 gap-3" onSubmit={submitAsset}>
          <TextField className="col-span-2" label="Наименование" value={draft.name} onChange={(event) => patchDraft({ name: event.target.value })} autoComplete="off" />
          <TextField label="Инв. номер" value={draft.inventoryNo} onChange={(event) => patchDraft({ inventoryNo: event.target.value })} autoComplete="off" />
          <SelectField label="МОЛ" value={draft.molId} onChange={(event) => patchDraft({ molId: event.target.value })}>
            {state.employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.fullName}
              </option>
            ))}
          </SelectField>
          <TextField className="col-span-2" label="Место" value={draft.location} onChange={(event) => patchDraft({ location: event.target.value })} autoComplete="off" />
          <SelectField className="col-span-2" label="Объект" value={draft.projectId} onChange={(event) => patchDraft({ projectId: event.target.value })}>
            <option value="">Офис</option>
            {state.projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </SelectField>
          <NumberField label="Баланс, сомони" value={draft.bookValueTjs} onChange={(event) => patchDraft({ bookValueTjs: event.target.value })} autoComplete="off" />
          <NumberField label="Износ, сомони" value={draft.depreciationTjs} onChange={(event) => patchDraft({ depreciationTjs: event.target.value })} autoComplete="off" />
          <p className="col-span-2 text-[13px] text-secondary">
            Остаток <span className="num text-ink">{residualPreview === null ? "—" : formatMoney(residualPreview, "TJS")}</span>
          </p>
          {formError ? <p className="col-span-2 text-[12px] text-bad-ink" role="alert">{formError}</p> : null}
        </form>
      </Modal>
    </>
  );
}

function EditAssetModal({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const state = useDemo();
  const can = useCan("assets");
  const [name, setName] = useState(asset.name);
  const [inventoryNo, setInventoryNo] = useState(asset.inventoryNo);
  const [molId, setMolId] = useState(asset.molId);
  const [location, setLocation] = useState(asset.location);
  const [projectId, setProjectId] = useState(asset.projectId ?? "");
  const [bookValue, setBookValue] = useState(String(asset.bookValueTjs));
  const [depreciation, setDepreciation] = useState(String(asset.depreciationTjs));
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const book = parseDecimal(bookValue);
  const wear = parseDecimal(depreciation);
  const residual = Number.isFinite(book) && Number.isFinite(wear) ? sub2(book, wear) : null;

  function close() {
    setError("");
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving || deleting) return;
    if (!name.trim() || !inventoryNo.trim() || !molId) {
      setError("Укажите наименование, инвентарный номер и МОЛ.");
      return;
    }
    if (!Number.isFinite(book) || !Number.isFinite(wear) || book < 0 || wear < 0) {
      setError("Стоимость и износ должны быть неотрицательными числами.");
      return;
    }
    if (wear > book) {
      setError("Износ не может быть больше балансовой стоимости.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await apiPatch(`/assets/${encodeURIComponent(asset.id)}`, {
        name: name.trim(),
        inventoryNo: inventoryNo.trim(),
        molId,
        location: location.trim(),
        projectId: projectId || null,
        bookValueTjs: book,
        depreciationTjs: wear,
      });
      await refreshDomains(["assets"]);
      onClose();
    } catch (reason) {
      setError(reasonOf(reason));
      setSaving(false);
    }
  }

  async function remove() {
    if (deleting) return;
    setDeleting(true);
    setError("");
    try {
      await apiDelete(`/assets/${encodeURIComponent(asset.id)}`);
      await refreshDomains(["assets"]);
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
      title="Карточка имущества"
      onClose={close}
      footer={
        confirmDelete ? (
          <>
            <span className="mr-auto text-[12px] text-bad-ink">Карточка будет удалена без возможности восстановления.</span>
            <Button onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="danger" onClick={() => void remove()} disabled={deleting}>
              {deleting ? "Удаляю…" : "Удалить безвозвратно"}
            </Button>
          </>
        ) : (
          <>
            {can.edit ? (
              <span className="mr-auto">
                <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={saving || deleting}>
                  Удалить позицию
                </Button>
              </span>
            ) : null}
            <Button onClick={close} disabled={deleting}>
              Отмена
            </Button>
            <Button type="submit" form="edit-asset" variant="primary" disabled={saving || deleting}>
              {saving ? "Сохраняю…" : "Сохранить"}
            </Button>
          </>
        )
      }
    >
      <form id="edit-asset" className="grid grid-cols-2 gap-3" onSubmit={submit}>
        <TextField className="col-span-2" label="Наименование" value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" />
        <TextField label="Инв. номер" value={inventoryNo} onChange={(event) => setInventoryNo(event.target.value)} autoComplete="off" />
        <SelectField label="МОЛ" value={molId} onChange={(event) => setMolId(event.target.value)}>
          {state.employees.map((employee) => (
            <option key={employee.id} value={employee.id}>
              {employee.fullName}
            </option>
          ))}
        </SelectField>
        <TextField className="col-span-2" label="Место" value={location} onChange={(event) => setLocation(event.target.value)} autoComplete="off" />
        <SelectField className="col-span-2" label="Объект" value={projectId} onChange={(event) => setProjectId(event.target.value)}>
          <option value="">Офис</option>
          {state.projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </SelectField>
        <NumberField label="Баланс, сомони" value={bookValue} onChange={(event) => setBookValue(event.target.value)} autoComplete="off" />
        <NumberField label="Износ, сомони" value={depreciation} onChange={(event) => setDepreciation(event.target.value)} autoComplete="off" />
        <p className="col-span-2 text-[13px] text-secondary">
          Остаток <span className="num text-ink">{residual === null ? "—" : formatMoney(residual, "TJS")}</span>
        </p>
        <p className="col-span-2 text-[12px] leading-5 text-secondary">
          Износ не может превышать балансовую стоимость. Инвентарный номер уникален внутри компании.
        </p>
        {error ? <p className="col-span-2 text-[12px] text-bad-ink" role="alert">{error}</p> : null}
      </form>
    </Modal>
  );
}
