"use client";

// Hydrates read-only slices of DemoState from the API when it is up (db:true). Otherwise the demoStore is used as is.
import { demoStore, type DemoState, type DemoStore } from "@wedom/shared";
import { apiGet, apiHealthy, apiLogin, getToken, setToken } from "@/lib/api-client";

export type ApiSlice = Partial<
  Pick<DemoState, "clients" | "leads" | "notifications" | "accounts" | "categories" | "cashTx" | "rates" | "payments">
>;

let slice: ApiSlice | null = null;
let dirty = false;
let version = 0;
const listeners = new Set<() => void>();

function bump() {
  version += 1;
  for (const listener of listeners) listener();
}

export function subscribeSlice(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function sliceVersion() {
  return version;
}

export function activeSlice(): ApiSlice | null {
  return dirty ? null : slice;
}

// Raw API rows -> DemoState shapes (extra DB fields such as tenantId are dropped, money is already numeric).
type Row = Record<string, unknown>;
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const textOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);
const num = (value: unknown): number => (typeof value === "number" ? value : Number(value ?? 0));

function adaptClient(r: Row): DemoState["clients"][number] {
  return {
    id: text(r.id), fullName: text(r.fullName), phone: text(r.phone), birthDate: text(r.birthDate),
    passportSeries: text(r.passportSeries), passportIssuedBy: text(r.passportIssuedBy), passportIssuedAt: text(r.passportIssuedAt),
    inn: text(r.inn), address: text(r.address), note: text(r.note), portalActive: r.portalActive === true,
  };
}

function adaptLead(r: Row): DemoState["leads"][number] {
  const notes = Array.isArray(r.notes) ? (r.notes as Row[]) : [];
  return {
    id: text(r.id), stage: r.stage as DemoState["leads"][number]["stage"], clientName: text(r.clientName), phone: text(r.phone),
    source: r.source as DemoState["leads"][number]["source"], projectId: text(r.projectId), roomsLabel: text(r.roomsLabel),
    budget: num(r.budget), budgetCurrency: r.budgetCurrency as DemoState["leads"][number]["budgetCurrency"], managerId: text(r.managerId),
    nextFollowupAt: textOrNull(r.nextFollowupAt), waiting: r.waiting === true,
    notes: notes.map((n) => ({ at: text(n.at), author: text(n.author), text: text(n.text) })),
  };
}

function adaptNotification(r: Row): DemoState["notifications"][number] {
  return {
    id: text(r.id), at: text(r.at), author: text(r.author), title: text(r.title), body: text(r.body), href: text(r.href),
    critical: r.critical === true, rule: r.rule === true, read: r.read === true,
  };
}

function adaptPayment(r: Row): DemoState["payments"][number] {
  return {
    id: text(r.id), contractId: textOrNull(r.contractId), unitId: text(r.unitId), clientId: text(r.clientId), paidAt: text(r.paidAt),
    paymentType: r.paymentType as DemoState["payments"][number]["paymentType"], currency: r.currency as DemoState["payments"][number]["currency"],
    amount: num(r.amount), exchangeRate: num(r.exchangeRate), amountUsd: num(r.amountUsd), amountTjs: num(r.amountTjs), purpose: text(r.purpose),
    status: r.status as DemoState["payments"][number]["status"], liquidationReason: textOrNull(r.liquidationReason),
    liquidatedBy: textOrNull(r.liquidatedBy), liquidatedAt: textOrNull(r.liquidatedAt), cashTxId: null,
  };
}

function adaptCashTx(r: Row): DemoState["cashTx"][number] {
  return {
    id: text(r.id), number: text(r.number), txDate: text(r.txDate), type: r.type as DemoState["cashTx"][number]["type"], accountId: text(r.accountId),
    counterAccountId: textOrNull(r.counterAccountId), projectId: textOrNull(r.projectId), categoryId: textOrNull(r.categoryId),
    contractId: textOrNull(r.contractId), counterpartyId: textOrNull(r.counterpartyId), currency: r.currency as DemoState["cashTx"][number]["currency"],
    amount: num(r.amount), exchangeRate: num(r.exchangeRate), amountUsd: num(r.amountUsd), amountTjs: num(r.amountTjs), balanceAfter: num(r.balanceAfter),
    purpose: text(r.purpose), status: r.status as DemoState["cashTx"][number]["status"], liquidationReason: textOrNull(r.liquidationReason),
    liquidatedBy: textOrNull(r.liquidatedBy), paymentId: textOrNull(r.paymentId),
  };
}

export async function hydrate(): Promise<void> {
  if (!getToken() || !(await apiHealthy())) {
    console.info("[wedom] data source: demo (API unavailable or not signed in)");
    return;
  }
  try {
    const [clients, leads, notifications, cash, payments] = await Promise.all([
      apiGet<Row[]>("/clients"),
      apiGet<Row[]>("/leads"),
      apiGet<Row[]>("/notifications"),
      apiGet<{ accounts: Row[]; categories: Row[]; transactions: Row[]; rates: Row[] }>("/cash"),
      apiGet<Row[]>("/payments"),
    ]);
    const demoAccounts = demoStore.getState().accounts;
    slice = {
      clients: clients.map(adaptClient),
      leads: leads.map(adaptLead),
      notifications: notifications.map(adaptNotification),
      accounts: cash.accounts.map((a) => ({
        id: text(a.id), name: text(a.name), type: a.type as DemoState["accounts"][number]["type"],
        currency: a.currency as DemoState["accounts"][number]["currency"], balance: num(a.balance),
        cashierIds: demoAccounts.find((d) => d.id === text(a.id))?.cashierIds ?? [],
      })),
      categories: cash.categories.map((c) => ({
        id: text(c.id), kind: c.kind as "income" | "expense", name: text(c.name), parentId: textOrNull(c.parentId),
      })),
      cashTx: cash.transactions.map(adaptCashTx),
      rates: cash.rates.map((x) => ({
        id: text(x.id), effectiveFrom: text(x.effectiveFrom), buyUsdToTjs: num(x.buyUsdToTjs), sellTjsToUsd: num(x.sellTjsToUsd), createdBy: text(x.createdBy),
      })),
      payments: payments.map(adaptPayment),
    };
    dirty = false;
    console.info("[wedom] data source: api (clients, leads, notifications, cash, payments); other screens: demo");
    bump();
  } catch {
    slice = null;
    console.info("[wedom] data source: demo (API read failed)");
  }
}

async function connect(email: string): Promise<void> {
  try {
    if (!(await apiHealthy())) {
      console.info("[wedom] data source: demo (API unavailable)");
      return;
    }
    const session = await apiLogin(email);
    setToken(session.token);
    await hydrate();
  } catch {
    console.info("[wedom] data source: demo (API login failed)");
  }
}

// Demo actions that change data held in an API slice. Writes are not on the API yet, so after one of them
// the screens fall back to the local demo data (which already contains the change) until reset or re-login.
const TOUCHES_SLICE: (keyof DemoStore)[] = [
  "markNotificationRead", "markAllRead", "addLead", "moveLead", "addClient", "createContract", "postPayment", "liquidatePayment",
  "postCash", "liquidateCash", "liquidateInvoice", "verifyBlock", "payPayroll", "addExchangeRate", "addAccount", "addCategory",
  "closePortalSession",
];

function wrap(store: DemoStore): DemoStore {
  const out = { ...store } as Record<string, unknown>;
  for (const key of TOUCHES_SLICE) {
    const fn = store[key] as (...args: unknown[]) => unknown;
    out[key] = (...args: unknown[]) => {
      if (slice && !dirty) {
        dirty = true;
        console.info("[wedom] local write: switching API slices back to demo data");
        bump();
      }
      return fn(...args);
    };
  }
  out.login = (email: string) => {
    const result = store.login(email);
    if (result.ok) {
      dirty = false;
      void connect(email);
    }
    return result;
  };
  out.logout = () => {
    setToken(null);
    slice = null;
    dirty = false;
    bump();
    store.logout();
  };
  out.reset = () => {
    store.reset();
    dirty = false;
    slice = null;
    bump();
    void hydrate();
  };
  return out as unknown as DemoStore;
}

export const syncedStore: DemoStore = wrap(demoStore);
