"use client";

import { useEffect, useState } from "react";
import { formatDate, formatMoney, type CashTransaction } from "@wedom/shared";
import { Alert, Button, Modal, SelectField, TextField } from "@wedom/ui";
import { apiPatch, reasonOf } from "@/lib/api-client";
import { refreshDomains } from "@/lib/api-sync";
import { useAppState } from "@/lib/app-state";
import { CASH_TYPE_LABEL } from "./labels";

/** An order made by hand. Orders born from a payment, an invoice, payroll or a utility charge are edited through that document. */
export function isManualOrder(tx: CashTransaction): boolean {
  return !tx.paymentId && !/^cash-(inv|payr|house|refund)-/.test(tx.id);
}

/**
 * Only the descriptive part of a posted order changes: purpose, object, category, counterparty.
 * Amount, date, accounts and type are fixed by posting; a mistake in them is a liquidation.
 */
export function CashEditDialog({ tx, onClose }: { tx: CashTransaction | null; onClose: () => void }) {
  const state = useAppState();
  const [purpose, setPurpose] = useState("");
  const [projectId, setProjectId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [counterpartyId, setCounterpartyId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!tx) return;
    setPurpose(tx.purpose);
    setProjectId(tx.projectId ?? "");
    setCategoryId(tx.categoryId ?? "");
    setCounterpartyId(tx.counterpartyId ?? "");
    setError("");
  }, [tx]);

  function close() {
    if (saving) return;
    onClose();
  }

  async function save() {
    if (!tx || saving) return;
    if (!purpose.trim()) {
      setError("Укажите назначение");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await apiPatch(`/cash/${encodeURIComponent(tx.id)}`, {
        purpose: purpose.trim(),
        projectId: projectId || null,
        categoryId: categoryId || null,
        counterpartyId: counterpartyId || null,
      });
      await refreshDomains(["cash"]);
      onClose();
    } catch (reason) {
      setError(reasonOf(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(tx)}
      title={tx ? `Изменить ${tx.number}` : "Изменить ордер"}
      onClose={close}
      footer={
        <>
          <Button disabled={saving} onClick={close}>
            Отмена
          </Button>
          <Button variant="primary" disabled={saving} onClick={() => void save()}>
            {saving ? "Сохраняю…" : "Сохранить"}
          </Button>
        </>
      }
    >
      {tx ? (
        <div className="grid gap-3">
          <p className="text-[12px] leading-5 text-secondary">
            {formatDate(tx.txDate)} · {CASH_TYPE_LABEL[tx.type]} · <span className="num">{formatMoney(tx.amount, tx.currency)}</span>. Сумма, дата и счета проведённого ордера не меняются.
          </p>
          <TextField label="Назначение" value={purpose} onChange={(event) => setPurpose(event.target.value)} autoFocus />
          <SelectField label="Объект" value={projectId} onChange={(event) => setProjectId(event.target.value)}>
            <option value="">Без объекта</option>
            {state.projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Статья" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            <option value="">Без статьи</option>
            {state.categories
              .filter((category) => (tx.type === "income" || tx.type === "expense" ? category.kind === tx.type : true))
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
          </SelectField>
          <SelectField label="Контрагент" value={counterpartyId} onChange={(event) => setCounterpartyId(event.target.value)}>
            <option value="">Без контрагента</option>
            {state.counterparties.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </SelectField>
          {error ? <Alert>{error}</Alert> : null}
        </div>
      ) : null}
    </Modal>
  );
}
