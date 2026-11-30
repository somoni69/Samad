"use client";

import { useState, type FormEvent } from "react";
import { formatMoney, sub2, sum2, type Asset } from "@wedom/shared";
import { Alert, Button, DataTable, Modal, NumberField, PageHeader, SelectField, TextField, focusFirstInvalid, type DataColumn } from "@wedom/ui";
import { downloadCsv } from "@/features/finance/csv";
import { Money } from "@/features/finance/display";
import { dash } from "@/features/finance/labels";
import { employeeLabel, projectLabel } from "@/features/finance/lookup";
import { apiDelete, apiPatch, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
import { useCan } from "@/lib/permissions";
import { useFindTerm } from "@/lib/find-param";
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

type AssetField = "name" | "inventoryNo" | "molId" | "location" | "book" | "wear";
type AssetErrors = Partial<Record<AssetField, string>>;

/** What an asset card must say, field by field: a list of six things in one line told nothing about which was missing. */
function assetProblems(input: { name: string; inventoryNo: string; molId: string; location: string; book: string; wear: string }): AssetErrors {
  const found: AssetErrors = {};
  if (!input.name.trim()) found.name = "Укажите наименование";
  if (!input.inventoryNo.trim()) found.inventoryNo = "Укажите инвентарный номер";
  if (!input.molId) found.molId = "Выберите материально ответственного";
  if (!input.location.trim()) found.location = "Укажите, где находится";
  const book = parseDecimal(input.book);
  const wear = parseDecimal(input.wear);
  if (!input.book.trim()) found.book = "Укажите балансовую стоимость";
  else if (!Number.isFinite(book) || book < 0) found.book = "Введите сумму не меньше нуля";
  if (!input.wear.trim()) found.wear = "Укажите износ, 0 — если нового";
  else if (!Number.isFinite(wear) || wear < 0) found.wear = "Введите сумму не меньше нуля";
  else if (!found.book && wear > book) found.wear = "Износ больше балансовой стоимости";
  return found;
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
  const [draftErrors, setDraftErrors] = useState<AssetErrors>({});
  const [draft, setDraft] = useState<AssetDraft>(() => blankAsset(state.employees[0]?.id ?? "", state.projects[0]?.id ?? ""));

  const rows: AssetLine[] = state.assets
    .map((asset) => ({ ...asset, residual: sub2(asset.bookValueTjs, asset.depreciationTjs) }))
    .sort((a, b) => a.inventoryNo.localeCompare(b.inventoryNo, "ru", { numeric: true }));



  const bookPreview = draft.bookValueTjs.trim() ? parseDecimal(draft.bookValueTjs) : null;
  const wearPreview = draft.depreciationTjs.trim() ? parseDecimal(draft.depreciationTjs) : null;
  const residualPreview =
    bookPreview !== null && wearPreview !== null && Number.isFinite(bookPreview) && Number.isFinite(wearPreview)
      ? sub2(bookPreview, wearPreview)
      : null;

  function patchDraft(partial: Partial<AssetDraft>) {
    setDraft((current) => ({ ...current, ...partial }));
    const touched = Object.keys(partial).map((key) => (key === "bookValueTjs" ? "book" : key === "depreciationTjs" ? "wear" : key));
    setDraftErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => !touched.includes(key) && !(key === "wear" && touched.includes("book")))));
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
    setDraftErrors({});
  }

  async function submitAsset(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const bookValueTjs = parseDecimal(draft.bookValueTjs);
    const depreciationTjs = parseDecimal(draft.depreciationTjs);
    const found = assetProblems({ name: draft.name, inventoryNo: draft.inventoryNo, molId: draft.molId, location: draft.location, book: draft.bookValueTjs, wear: draft.depreciationTjs });
    if (Object.keys(found).length > 0) {
      setDraftErrors(found);
      focusFirstInvalid();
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
        actions={
          can.create ? (
            <Button variant="primary" onClick={() => setCreating(true)}>
              + Имущество
            </Button>
          ) : null
        }
      />
      <DataTable
        moreItems={can.export ? [{ label: "Скачать CSV", onSelect: exportCsv }] : undefined}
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
        <form id="add-asset" noValidate className="grid grid-cols-2 gap-3" onSubmit={submitAsset}>
          <TextField className="col-span-2" label="Наименование" value={draft.name} error={draftErrors.name} onChange={(event) => patchDraft({ name: event.target.value })} autoComplete="off" />
          <TextField label="Инв. номер" value={draft.inventoryNo} error={draftErrors.inventoryNo} onChange={(event) => patchDraft({ inventoryNo: event.target.value })} autoComplete="off" />
          <SelectField label="МОЛ" value={draft.molId} error={draftErrors.molId} onChange={(event) => patchDraft({ molId: event.target.value })}>
            {state.employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.fullName}
              </option>
            ))}
          </SelectField>
          <TextField className="col-span-2" label="Место" value={draft.location} error={draftErrors.location} onChange={(event) => patchDraft({ location: event.target.value })} autoComplete="off" />
          <SelectField className="col-span-2" label="Объект" value={draft.projectId} onChange={(event) => patchDraft({ projectId: event.target.value })}>
            <option value="">Офис</option>
            {state.projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </SelectField>
          <NumberField label="Баланс, сомони" value={draft.bookValueTjs} error={draftErrors.book} onChange={(event) => patchDraft({ bookValueTjs: event.target.value })} autoComplete="off" />
          <NumberField label="Износ, сомони" value={draft.depreciationTjs} error={draftErrors.wear} onChange={(event) => patchDraft({ depreciationTjs: event.target.value })} autoComplete="off" />
          <p className="col-span-2 text-[13px] text-secondary">
            Остаток <span className="num text-ink">{residualPreview === null ? "—" : formatMoney(residualPreview, "TJS")}</span>
          </p>
          {formError ? <Alert className="col-span-2">{formError}</Alert> : null}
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
  const [errors, setErrors] = useState<AssetErrors>({});
  const clear = (key: AssetField) => setErrors((prev) => ({ ...prev, [key]: undefined }));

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
    // Место у старых карточек могло быть пустым: при правке его не требуем, как и раньше.
    const found = assetProblems({ name, inventoryNo, molId, location: location || "—", book: bookValue, wear: depreciation });
    if (Object.keys(found).length > 0) {
      setErrors(found);
      focusFirstInvalid();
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
      <form id="edit-asset" noValidate className="grid grid-cols-2 gap-3" onSubmit={submit}>
        <TextField className="col-span-2" label="Наименование" value={name} error={errors.name} onChange={(event) => { setName(event.target.value); clear("name"); }} autoComplete="off" />
        <TextField label="Инв. номер" value={inventoryNo} error={errors.inventoryNo} onChange={(event) => { setInventoryNo(event.target.value); clear("inventoryNo"); }} autoComplete="off" />
        <SelectField label="МОЛ" value={molId} error={errors.molId} onChange={(event) => { setMolId(event.target.value); clear("molId"); }}>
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
        <NumberField label="Баланс, сомони" value={bookValue} error={errors.book} onChange={(event) => { setBookValue(event.target.value); clear("book"); clear("wear"); }} autoComplete="off" />
        <NumberField label="Износ, сомони" value={depreciation} error={errors.wear} onChange={(event) => { setDepreciation(event.target.value); clear("wear"); }} autoComplete="off" />
        <p className="col-span-2 text-[13px] text-secondary">
          Остаток <span className="num text-ink">{residual === null ? "—" : formatMoney(residual, "TJS")}</span>
        </p>
        <p className="col-span-2 text-[12px] leading-5 text-secondary">
          Износ не может превышать балансовую стоимость. Инвентарный номер уникален внутри компании.
        </p>
        {error ? <Alert className="col-span-2">{error}</Alert> : null}
      </form>
    </Modal>
  );
}
