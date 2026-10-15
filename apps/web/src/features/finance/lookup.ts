import {
  accountById,
  blockById,
  categoryById,
  clientById,
  counterpartyById,
  employeeById,
  projectById,
  unitById,
  type CashTransaction,
  type DemoState,
} from "@wedom/shared";

export function accountLabel(state: DemoState, id: string | null | undefined) {
  return accountById(state, id)?.name ?? "";
}

export function projectLabel(state: DemoState, id: string | null | undefined) {
  return projectById(state, id)?.name ?? "";
}

export function categoryLabel(state: DemoState, id: string | null | undefined) {
  return categoryById(state, id)?.name ?? "";
}

export function counterpartyLabel(state: DemoState, id: string | null | undefined) {
  return counterpartyById(state, id)?.name ?? "";
}

export function employeeLabel(state: DemoState, id: string | null | undefined) {
  return employeeById(state, id)?.fullName ?? "";
}

export function txParty(state: DemoState, tx: CashTransaction) {
  const parts = [categoryLabel(state, tx.categoryId), counterpartyLabel(state, tx.counterpartyId)].filter(Boolean);
  if (tx.counterAccountId) {
    const counter = accountLabel(state, tx.counterAccountId);
    if (counter) parts.push(`на ${counter}`);
  }
  if (!parts.length) return tx.purpose;
  return parts.join(" · ");
}

export function unitCaption(state: DemoState, unitId: string) {
  const unit = unitById(state, unitId);
  if (!unit) return unitId;
  const project = projectLabel(state, unit.projectId);
  const block = blockById(state, unit.blockId)?.name ?? "";
  const place = [project, block].filter(Boolean).join(" · ");
  return `${place}${place ? ", " : ""}кв. ${unit.unitNumber}, подъезд ${unit.entrance}, эт. ${unit.floor}`;
}

export function ownerName(state: DemoState, unitId: string) {
  return clientById(state, `cl-${unitId}`)?.fullName ?? "";
}
