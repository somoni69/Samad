"use client";

import { useState } from "react";
import type { CashCategory } from "@wedom/shared";
import { Button, DataTable, KpiGrid, Modal, PageHeader, SelectField, Tabs, TextField, type DataColumn } from "@wedom/ui";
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
  const [kind, setKind] = useState<Kind>("income");
  const [open, setOpen] = useState(false);
  const income = state.categories.filter((row) => row.kind === "income").length;
  const expense = state.categories.filter((row) => row.kind === "expense").length;
  const rows = state.categories.filter((row) => row.kind === kind).map((row, index) => ({ ...row, n: index + 1 }));

  return (
    <>
      <PageHeader
        title="Категории"
        description="Статьи прихода и расхода."
        actions={
          can.create ? (
            <Button variant="primary" onClick={() => setOpen(true)}>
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
      <DataTable exportName={can.export ? "categories" : undefined} rows={rows} columns={COLUMNS} getRowId={(row) => row.id} empty="Нет статей" />
      {open ? <CategoryModal preset={kind} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function CategoryModal({ preset, onClose }: { preset: Kind; onClose: () => void }) {
  const actions = useDemoActions();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<Kind>(preset);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (saving) return;
    if (!name.trim()) {
      setError("Укажите название статьи.");
      return;
    }
    setSaving(true);
    const result = await actions.addCategory({ name: name.trim(), kind });
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    onClose();
  }

  return (
    <Modal
      open
      title="Новая статья"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" disabled={saving} onClick={submit}>
            {saving ? "Сохраняю…" : "Сохранить"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <TextField label="Название" value={name} onChange={(event) => setName(event.target.value)} autoFocus />
        <SelectField label="Вид" value={kind} onChange={(event) => setKind(event.target.value as Kind)}>
          <option value="income">Приход</option>
          <option value="expense">Расход</option>
        </SelectField>
        {error ? <p className="text-[12px] text-bad-ink" role="alert">{error}</p> : null}
      </div>
    </Modal>
  );
}
