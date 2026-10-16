"use client";

import type { DemoState } from "@wedom/shared";

/** «ЖК» chosen in the sidebar: empty means all complexes. Kept in browser storage; modules see only that complex's data. */
let scope = "";
const listeners = new Set<() => void>();

export function getScope(): string {
  return scope;
}

export function subscribeScope(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setScope(next: string) {
  scope = next;
  try {
    window.localStorage.setItem("wedom.project", next);
  } catch {
    /* storage is optional */
  }
  listeners.forEach((listener) => listener());
}

export function loadScope() {
  try {
    const saved = window.localStorage.getItem("wedom.project") ?? "";
    if (saved !== scope) {
      scope = saved;
      listeners.forEach((listener) => listener());
    }
  } catch {
    /* storage is optional */
  }
}

export function scopeState(state: DemoState, projectId: string): DemoState {
  if (!projectId) return state;
  const blocks = state.blocks.filter((row) => row.projectId === projectId);
  const units = state.units.filter((row) => row.projectId === projectId);
  const unitIds = new Set(units.map((row) => row.id));
  const blockIds = new Set(blocks.map((row) => row.id));
  const contracts = state.contracts.filter((row) => unitIds.has(row.unitId));
  const contractIds = new Set(contracts.map((row) => row.id));
  return {
    ...state,
    blocks,
    units,
    leads: state.leads.filter((row) => row.projectId === projectId),
    contracts,
    scheduleItems: state.scheduleItems.filter((row) => contractIds.has(row.contractId)),
    payments: state.payments.filter((row) => unitIds.has(row.unitId)),
    cashTx: state.cashTx.filter((row) => row.projectId === projectId),
    stocks: state.stocks.filter((row) => row.projectId === projectId),
    invoices: state.invoices.filter((row) => row.projectId === projectId),
    requisitions: state.requisitions.filter((row) => row.fromProjectId === projectId),
    tasks: state.tasks.filter((row) => !row.projectId || row.projectId === projectId),
    assets: state.assets.filter((row) => !row.projectId || row.projectId === projectId),
    construction: state.construction.filter((row) => blockIds.has(row.blockId)),
  };
}
