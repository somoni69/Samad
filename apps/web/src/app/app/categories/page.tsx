"use client";

import { useState, type FormEvent } from "react";
import type { CashCategory } from "@wedom/shared";
import { Button, DataTable, KpiGrid, Modal, PageHeader, SelectField, Tabs, TextField, type DataColumn } from "@wedom/ui";
import { apiDelete, apiPatch, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";

type Kind = "income" | "expense";
type CategoryRow = CashCategory & { n: number };

const KIND_LABEL: Record<Kind, string> = {
  income: "Приход",
  expense: "Расход",
};

const COLUMNS: DataColumn<CategoryRow>[] = [
  {
    id: "n",
    header: "№",
    numeric: true,
    width: "64px",
    sortValue: (row) => row.n,
    cell: (row) => row.n,
  },
  {
    id: "name",
    header: "Статья",
    sortValue: (row) => row.name,
    cell: (row) => row.name,
  },
  {
    id: "kind",
    header: "Вид",
    width: "120px",
    sortValue: (row) => KIND_LABEL[row.kind],
    cell: (row) => KIND_LABEL[row.kind],
  },
];

export default function CategoriesPage() {
  const state = useDemo();
  const can = useCan("categories");
  const live = useDataMode() === "live";
  const [kind, setKind] = useState<Kind>("income");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CashCategory | null>(null);
  const income = state.categories.filter((row) => row.kind === "income").length;
  const expense = state.categories.filter((row) => row.kind === "expense").length;
  const rows = state.categories.filter((row) => row.kind === kind).map((row, index) => ({ ...row, n: index + 1 }));

  return (
    <>
      <PageHeader
        title="Категории"
        description={live && can.edit ? "Статьи прихода и расхода. Клик по строке открывает статью для правки." : "Статьи прихода и расхода."}
        actions={
          can.create ? (
            <Button variant="primary" onClick={() => setCreating(true)}>
              + Статья
            </Button>
          ) : null
        }
      />
      <KpiGrid
        items={[
          { label: "Приход", value: String(income) },
          { label: "Расход", value: String(expense) },
        ]}
      />
      <Tabs
        tabs={[
          { id: "income", label: "Приход" },
          { id: "expense", label: "Расход" },
        ]}
        value={kind}
        onChange={(id) => setKind(id as Kind)}
      />
      <DataTable
        exportName={can.export ? "categories" : undefined}
        rows={rows}
        columns={COLUMNS}
        getRowId={(row) => row.id}
        empty="Нет статей"
        onRowClick={live && can.edit ? (row) => setEditing(row) : undefined}
      />
      {creating || editing ? (
        <CategoryModal
          key={editing?.id ?? "new"}
          preset={kind}
          category={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
        />
      ) : null}
    </>
  );
}

function CategoryModal({ preset, category, onClose }: { preset: Kind; category: CashCategory | null; onClose: () => void }) {
  const actions = useDemoActions();
  const [name, setName] = useState(category?.name ?? "");
  const [kind, setKind] = useState<Kind>(category?.kind ?? preset);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  function close() {
    setError("");
    onClose();
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (saving || deleting) return;
    if (!name.trim()) {
      setError("Укажите название статьи.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (category) {
        await apiPatch(`/cash/categories/${encodeURIComponent(category.id)}`, { name: name.trim(), kind });
        await refreshDomains(["cash"]);
      } else {
        const result = await actions.addCategory({ name: name.trim(), kind });
        if (!result.ok) {
          setError(result.reason);
          setSaving(false);
          return;
        }
      }
      onClose();
    } catch (reason) {
      setError(reasonOf(reason));
      setSaving(false);
    }
  }

  async function remove() {
    if (!category) return;
    setDeleting(true);
    setError("");
    try {
      await apiDelete(`/cash/categories/${encodeURIComponent(category.id)}`);
      await refreshDomains(["cash"]);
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
      title={category ? "Статья" : "Новая статья"}
      onClose={close}
      footer={
        category && confirmDelete ? (
          <>
            <span className="mr-auto text-[12px] text-bad-ink">Статья будет удалена без возможности восстановления.</span>
            <Button onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="danger" onClick={remove} disabled={deleting}>
              {deleting ? "Удаляю…" : "Удалить безвозвратно"}
            </Button>
          </>
        ) : (
          <>
            {category ? (
              <span className="mr-auto">
                <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={saving}>
                  Удалить статью
                </Button>
              </span>
            ) : null}
            <Button onClick={close} disabled={deleting}>
              Отмена
            </Button>
            <Button variant="primary" type="submit" form="category-form" disabled={saving || deleting}>
              {saving ? "Сохраняю…" : "Сохранить"}
            </Button>
          </>
        )
      }
    >
      <form id="category-form" className="grid gap-3" onSubmit={submit}>
        <TextField label="Название" value={name} onChange={(event) => setName(event.target.value)} autoFocus />
        <SelectField label="Вид" value={kind} onChange={(event) => setKind(event.target.value as Kind)}>
          <option value="income">Приход</option>
          <option value="expense">Расход</option>
        </SelectField>
        {category ? (
          <p className="text-[12px] leading-5 text-secondary">
            Вид статьи нельзя изменить, если по ней уже есть операции; удаление тоже доступно только для неиспользуемой статьи.
          </p>
        ) : null}
        {error ? <p className="text-[12px] text-bad-ink" role="alert">{error}</p> : null}
      </form>
    </Modal>
  );
}
