"use client";

// Buyer cabinet (/lk) over the API. Separate from the staff session: its own token (sessionStorage "wedom.portal.token"),
// its own data, built only from GET /portal/me which the API scopes to the signed-in buyer. When the API is down the
// cabinet falls back to the demoStore, like the rest of the app.
import { demoStore, type ActionResult, type DemoState } from "@wedom/shared";
import { useSyncExternalStore } from "react";
import { API_URL, apiHealthy, errorReason } from "@/lib/api-client";

const KEY = "wedom.portal.token";

type Row = Record<string, unknown>;
interface Me {
  today: string;
  client: Row;
  contracts: Row[];
  scheduleItems: Row[];
  payments: Row[];
  units: Row[];
  blocks: Row[];
  projects: Row[];
  housingCharges: Row[];
}

export interface PortalView {
  clientId: string;
  state: DemoState;
}

let token: string | null = null;
let view: PortalView | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function readToken(): string | null {
  if (token) return token;
  if (typeof window === "undefined") return null;
  try {
    token = window.sessionStorage.getItem(KEY);
  } catch {
    token = null;
  }
  return token;
}

function writeToken(next: string | null) {
  token = next;
  try {
    if (next) window.sessionStorage.setItem(KEY, next);
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // in-memory token is enough
  }
}

const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const n = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0) || 0);

function build(me: Me): PortalView {
  const base = demoStore.getState();
  const state = {
    ...base,
    today: me.today,
    clients: [{
      id: s(me.client.id), fullName: s(me.client.fullName), phone: s(me.client.phone), birthDate: "", passportSeries: "", passportIssuedBy: "",
      passportIssuedAt: "", inn: "", address: "", note: "", portalActive: true,
    }],
    contracts: me.contracts.map((r) => ({
      id: s(r.id), number: s(r.number), unitId: s(r.unitId), clientId: s(r.clientId), managerId: "", signedDate: s(r.signedDate),
      currency: r.currency, exchangeRate: 1, totalAmount: n(r.totalAmount), downPayment: n(r.downPayment), status: r.status,
    })),
    scheduleItems: me.scheduleItems.map((r) => ({
      id: s(r.id), contractId: s(r.contractId), installmentNumber: n(r.installmentNumber), dueDate: s(r.dueDate), plannedAmount: n(r.plannedAmount), paidAmount: n(r.paidAmount),
    })),
    payments: me.payments.map((r) => ({
      id: s(r.id), contractId: r.contractId == null ? null : s(r.contractId), unitId: s(r.unitId), clientId: s(r.clientId), paidAt: s(r.paidAt),
      paymentType: r.paymentType, currency: r.currency, amount: n(r.amount), exchangeRate: 1, amountUsd: 0, amountTjs: 0, purpose: s(r.purpose),
      status: r.status, liquidationReason: null, liquidatedBy: null, liquidatedAt: null, cashTxId: null,
    })),
    units: me.units.map((r) => ({
      id: s(r.id), blockId: s(r.blockId), projectId: s(r.projectId), entrance: n(r.entrance), floor: n(r.floor), unitNumber: s(r.unitNumber),
      category: r.category, rooms: n(r.rooms), areaSqm: n(r.areaSqm), pricePerSqm: n(r.pricePerSqm), currency: r.currency, status: r.status,
    })),
    blocks: me.blocks.map((r) => ({
      id: s(r.id), projectId: s(r.projectId), name: s(r.name), floors: n(r.floors), entrances: n(r.entrances), constructionStatus: "building",
      plannedCompletion: s(r.plannedCompletion), commissionedAt: null, showProgressToBuyers: r.showProgressToBuyers === true, readinessPct: n(r.readinessPct),
      delayDays: n(r.delayDays), currentStage: s(r.currentStage), foremanId: "", lastVerifiedAt: null, plannedBudgetTjs: 0, facadeImageUrl: null,
    })),
    projects: me.projects.map((r) => ({ id: s(r.id), name: s(r.name), address: s(r.address), status: "active" })),
    housingCharges: me.housingCharges.map((r) => ({
      id: s(r.id), unitId: s(r.unitId), period: s(r.period), areaSqm: n(r.areaSqm), tariffPerSqm: n(r.tariffPerSqm), charged: n(r.charged), paid: n(r.paid),
    })),
  } as unknown as DemoState;
  return { clientId: s(me.client.id), state };
}

async function load(): Promise<boolean> {
  const t = readToken();
  if (!t) return false;
  try {
    const response = await fetch(`${API_URL}/portal/me`, { headers: { Authorization: `Bearer ${t}` } });
    if (!response.ok) throw new Error(String(response.status));
    view = build((await response.json()) as Me);
    emit();
    return true;
  } catch {
    writeToken(null);
    view = null;
    emit();
    return false;
  }
}

/** null = API unavailable (caller falls back to demoStore.loginPortal); otherwise the API's verdict. */
export async function portalLogin(phone: string, code: string): Promise<ActionResult | null> {
  if (!(await apiHealthy())) return null;
  try {
    const response = await fetch(`${API_URL}/portal/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, code }) });
    if (!response.ok) {
      // A refusal must reach the buyer. Returning null here would retry against the demo state and open
      // a cabinet the server just denied.
      return { ok: false, reason: errorReason(await response.json().catch(() => null), response.status) };
    }
    writeToken(((await response.json()) as { token: string }).token);
    return (await load()) ? { ok: true } : { ok: false, reason: "Вход подтверждён, но кабинет не открылся. Повторите попытку." };
  } catch {
    return { ok: false, reason: "Сервер недоступен. Повторите попытку." };
  }
}

export function portalLogout() {
  writeToken(null);
  view = null;
  emit();
}

export async function portalRestore() {
  if (!view && readToken()) await load();
}

export function usePortalView(): PortalView | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => view,
    () => null,
  );
}
