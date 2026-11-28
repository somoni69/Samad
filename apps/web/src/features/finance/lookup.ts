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

/** Two-sided orders move money between accounts: the journal has to show both, or an account's balance cannot be reconciled. */
export function cashAccountsLabel(state: DemoState, tx: CashTransaction) {
  const from = accountLabel(state, tx.accountId) || "—";
  const to = tx.counterAccountId ? accountLabel(state, tx.counterAccountId) : "";
  return to ? `${from} → ${to}` : from;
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

/** Для строки таблицы: без подъезда и этажа (список и так идёт по подъездам и этажам), полная подпись — в подсказке. */
export function unitCaptionShort(state: DemoState, unitId: string) {
  const unit = unitById(state, unitId);
  if (!unit) return unitId;
  const project = projectLabel(state, unit.projectId);
  const block = blockById(state, unit.blockId)?.name ?? "";
  const place = [project, block].filter(Boolean).join(" · ");
  return `${place}${place ? ", " : ""}кв. ${unit.unitNumber}`;
}

/** Owner comes from the unit's live contract; the demo seed keeps a client under `cl-<unitId>` as a fallback. */
export function ownerOfUnit(state: DemoState, unitId: string) {
  const contract = state.contracts.find((item) => item.unitId === unitId && item.status !== "terminated");
  return clientById(state, contract?.clientId) ?? clientById(state, `cl-${unitId}`);
}

/**
 * Name and phone of a unit's owner for the utilities screen. The housing role reads no contracts, so the live CRM
 * sends the owners with the utilities (`housingOwners`); without them every «Собственник» cell read «—».
 */
export function unitOwner(state: DemoState, unitId: string): { name: string; phone: string } | null {
  const client = ownerOfUnit(state, unitId);
  if (client) return { name: client.fullName, phone: client.phone };
  const sent = state.housingOwners?.find((item) => item.unitId === unitId);
  return sent ? { name: sent.name, phone: sent.phone } : null;
}

export function ownerName(state: DemoState, unitId: string) {
  return unitOwner(state, unitId)?.name ?? "";
}
