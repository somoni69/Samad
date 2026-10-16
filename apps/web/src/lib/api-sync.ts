"use client";

// Hydrates read slices of DemoState from the API when it is up (db:true). Otherwise the demoStore is used as is.
// Writes stay on demoStore, except liquidations and postPayment which go to the API when every domain they touch
// is still served by the API (see ROUTED). A local write marks the domains it touches as "dirty": those domains
// fall back to the local demo data until reset or re-login.
import { demoStore, type DemoState, type DemoStore } from "@wedom/shared";
import { API_URL, apiGet, apiHealthy, apiLogin, apiPost, getToken, setToken } from "@/lib/api-client";

type DomainKey =
  | "clients" | "leads" | "notifications" | "cash" | "payments" | "structure" | "contracts" | "warehouse"
  | "housing" | "payroll" | "settings" | "people" | "construction" | "assets" | "counterparties" | "tasks" | "audit";

const DOMAIN_KEYS: Record<DomainKey, (keyof DemoState)[]> = {
  clients: ["clients", "portalSessions"],
  leads: ["leads"],
  notifications: ["notifications"],
  cash: ["accounts", "categories", "cashTx", "rates"],
  payments: ["payments"],
  structure: ["projects", "blocks", "units"],
  contracts: ["contracts", "scheduleItems"],
  warehouse: ["stocks", "invoices", "requisitions"],
  housing: ["housingCharges", "housingRequests"],
  payroll: ["payroll"],
  settings: ["modules", "rules", "smsTemplates"],
  people: ["employees", "users"],
  construction: ["construction"],
  assets: ["assets"],
  counterparties: ["counterparties"],
  tasks: ["tasks"],
  audit: ["audit"],
};

type Slice = Partial<DemoState>;
let slice: Slice | null = null;
let active: Slice | null = null;
const dirty = new Set<DomainKey>();
let version = 0;
const listeners = new Set<() => void>();

function recompute() {
  if (!slice) {
    active = null;
    return;
  }
  const next: Record<string, unknown> = {};
  for (const [domain, keys] of Object.entries(DOMAIN_KEYS) as [DomainKey, (keyof DemoState)[]][]) {
    if (dirty.has(domain)) continue;
    for (const key of keys) if (slice[key] !== undefined) next[key] = slice[key];
  }
  active = next as Slice;
}

function bump() {
  recompute();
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

export function activeSlice(): Partial<DemoState> | null {
  return active;
}

// Raw API rows -> DemoState shapes (extra DB fields such as tenantId are dropped, money is already numeric).
type Row = Record<string, unknown>;
type Of<K extends keyof DemoState> = DemoState[K] extends (infer T)[] ? T : never;
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const textOrNull = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const num = (value: unknown): number => (typeof value === "number" ? value : Number(value ?? 0));
const numOrNull = (value: unknown): number | null => (value === null || value === undefined ? null : num(value));
const list = (value: unknown): Row[] => (Array.isArray(value) ? (value as Row[]) : []);

function adaptClient(r: Row): Of<"clients"> {
  return {
    id: text(r.id), fullName: text(r.fullName), phone: text(r.phone), birthDate: text(r.birthDate),
    passportSeries: text(r.passportSeries), passportIssuedBy: text(r.passportIssuedBy), passportIssuedAt: text(r.passportIssuedAt),
    inn: text(r.inn), address: text(r.address), note: text(r.note), portalActive: r.portalActive === true,
  };
}

function adaptLead(r: Row): Of<"leads"> {
  return {
    id: text(r.id), stage: r.stage as Of<"leads">["stage"], clientName: text(r.clientName), phone: text(r.phone),
    source: r.source as Of<"leads">["source"], projectId: text(r.projectId), roomsLabel: text(r.roomsLabel),
    budget: num(r.budget), budgetCurrency: r.budgetCurrency as Of<"leads">["budgetCurrency"], managerId: text(r.managerId),
    nextFollowupAt: textOrNull(r.nextFollowupAt), waiting: r.waiting === true,
    notes: list(r.notes).map((n) => ({ at: text(n.at), author: text(n.author), text: text(n.text) })),
  };
}

function adaptNotification(r: Row): Of<"notifications"> {
  return {
    id: text(r.id), at: text(r.at), author: text(r.author), title: text(r.title), body: text(r.body), href: text(r.href),
    critical: r.critical === true, rule: r.rule === true, read: r.read === true,
  };
}

function adaptPayment(r: Row): Of<"payments"> {
  return {
    id: text(r.id), contractId: textOrNull(r.contractId), unitId: text(r.unitId), clientId: text(r.clientId), paidAt: text(r.paidAt),
    paymentType: r.paymentType as Of<"payments">["paymentType"], currency: r.currency as Of<"payments">["currency"],
    amount: num(r.amount), exchangeRate: num(r.exchangeRate), amountUsd: num(r.amountUsd), amountTjs: num(r.amountTjs), purpose: text(r.purpose),
    status: r.status as Of<"payments">["status"], liquidationReason: textOrNull(r.liquidationReason),
    liquidatedBy: textOrNull(r.liquidatedBy), liquidatedAt: textOrNull(r.liquidatedAt), cashTxId: null,
  };
}

function adaptCashTx(r: Row): Of<"cashTx"> {
  return {
    id: text(r.id), number: text(r.number), txDate: text(r.txDate), type: r.type as Of<"cashTx">["type"], accountId: text(r.accountId),
    counterAccountId: textOrNull(r.counterAccountId), projectId: textOrNull(r.projectId), categoryId: textOrNull(r.categoryId),
    contractId: textOrNull(r.contractId), counterpartyId: textOrNull(r.counterpartyId), currency: r.currency as Of<"cashTx">["currency"],
    amount: num(r.amount), exchangeRate: num(r.exchangeRate), amountUsd: num(r.amountUsd), amountTjs: num(r.amountTjs), balanceAfter: num(r.balanceAfter),
    purpose: text(r.purpose), status: r.status as Of<"cashTx">["status"], liquidationReason: textOrNull(r.liquidationReason),
    liquidatedBy: textOrNull(r.liquidatedBy), paymentId: textOrNull(r.paymentId),
  };
}

function adaptProject(r: Row): Of<"projects"> {
  return { id: text(r.id), name: text(r.name), address: text(r.address), status: r.status as Of<"projects">["status"] };
}

// Facades are stored as files by the API and referenced by a relative URL; data URLs (demo fallback) pass through.
function fileUrl(value: string | null): string | null {
  return value && value.startsWith("/files/") ? `${API_URL}${value}` : value;
}

function adaptBlock(r: Row): Of<"blocks"> {
  return {
    id: text(r.id), projectId: text(r.projectId), name: text(r.name), floors: num(r.floors), entrances: num(r.entrances),
    constructionStatus: r.constructionStatus as Of<"blocks">["constructionStatus"], plannedCompletion: text(r.plannedCompletion),
    commissionedAt: textOrNull(r.commissionedAt), showProgressToBuyers: r.showProgressToBuyers === true, readinessPct: num(r.readinessPct),
    delayDays: num(r.delayDays), currentStage: text(r.currentStage), foremanId: text(r.foremanId), lastVerifiedAt: textOrNull(r.lastVerifiedAt),
    plannedBudgetTjs: num(r.plannedBudgetTjs), facadeImageUrl: fileUrl(textOrNull(r.facadeImageUrl)),
  };
}

function adaptUnit(r: Row): Of<"units"> {
  return {
    id: text(r.id), blockId: text(r.blockId), projectId: text(r.projectId), entrance: num(r.entrance), floor: num(r.floor),
    unitNumber: text(r.unitNumber), category: r.category as Of<"units">["category"], rooms: num(r.rooms), areaSqm: num(r.areaSqm),
    pricePerSqm: num(r.pricePerSqm), currency: r.currency as Of<"units">["currency"], status: r.status as Of<"units">["status"],
  };
}

function adaptContract(r: Row): Of<"contracts"> {
  return {
    id: text(r.id), number: text(r.number), unitId: text(r.unitId), clientId: text(r.clientId), managerId: text(r.managerId),
    signedDate: text(r.signedDate), currency: r.currency as Of<"contracts">["currency"], exchangeRate: num(r.exchangeRate),
    totalAmount: num(r.totalAmount), downPayment: num(r.downPayment), status: r.status as Of<"contracts">["status"],
  };
}

function adaptSchedule(r: Row): Of<"scheduleItems"> {
  return {
    id: text(r.id), contractId: text(r.contractId), installmentNumber: num(r.installmentNumber), dueDate: text(r.dueDate),
    plannedAmount: num(r.plannedAmount), paidAmount: num(r.paidAmount),
  };
}

function adaptStock(r: Row): Of<"stocks"> {
  return {
    id: text(r.id), projectId: text(r.projectId), material: text(r.material), unit: text(r.unit), quantity: num(r.quantity),
    avgPriceUsd: num(r.avgPriceUsd), avgPriceTjs: num(r.avgPriceTjs),
  };
}

function adaptInvoice(r: Row): Of<"invoices"> {
  return {
    id: text(r.id), number: text(r.number), date: text(r.date), projectId: text(r.projectId), supplierDoc: text(r.supplierDoc),
    counterpartyId: text(r.counterpartyId), settlement: r.settlement as Of<"invoices">["settlement"], currency: r.currency as Of<"invoices">["currency"],
    amount: num(r.amount), exchangeRate: num(r.exchangeRate), amountUsd: num(r.amountUsd), amountTjs: num(r.amountTjs), note: text(r.note),
    status: r.status as Of<"invoices">["status"], liquidationReason: textOrNull(r.liquidationReason),
    lines: list(r.lines).map((l) => ({
      material: text(l.material), unit: text(l.unit), quantity: num(l.quantity), price: num(l.price), currency: l.currency as Of<"invoices">["currency"],
    })),
  };
}

function adaptRequisition(r: Row): Of<"requisitions"> {
  return {
    id: text(r.id), number: text(r.number), date: text(r.date), type: r.type as Of<"requisitions">["type"], fromProjectId: text(r.fromProjectId),
    toLabel: text(r.toLabel), amountUsd: num(r.amountUsd), amountTjs: num(r.amountTjs), createdBy: text(r.createdBy), issuedBy: textOrNull(r.issuedBy),
    status: r.status as Of<"requisitions">["status"],
    lines: list(r.lines).map((l) => ({ material: text(l.material), unit: text(l.unit), quantity: num(l.quantity) })),
  };
}

function adaptEmployee(r: Row): Of<"employees"> {
  return {
    id: text(r.id), fullName: text(r.fullName), position: text(r.position), department: text(r.department), phone: text(r.phone),
    salaryTjs: num(r.salaryTjs), salesPercent: num(r.salesPercent), status: r.status as Of<"employees">["status"],
  };
}

function adaptUser(r: Row): Of<"users"> {
  return {
    id: text(r.id), employeeId: text(r.employeeId), email: text(r.email), phone: text(r.phone), role: r.role as Of<"users">["role"], active: r.active === true,
  };
}

function adaptConstruction(r: Row): Of<"construction"> {
  return {
    id: text(r.id), blockId: text(r.blockId), stageName: text(r.stageName), plannedStart: text(r.plannedStart), plannedEnd: text(r.plannedEnd),
    progressPct: num(r.progressPct), delayDays: num(r.delayDays), responsibleId: text(r.responsibleId),
  };
}

function adaptAsset(r: Row): Of<"assets"> {
  return {
    id: text(r.id), name: text(r.name), inventoryNo: text(r.inventoryNo), molId: text(r.molId), location: text(r.location),
    projectId: textOrNull(r.projectId), bookValueTjs: num(r.bookValueTjs), depreciationTjs: num(r.depreciationTjs),
  };
}

function adaptCounterparty(r: Row): Of<"counterparties"> {
  return { id: text(r.id), name: text(r.name), inn: text(r.inn), contact: text(r.contact), phone: text(r.phone), specialty: text(r.specialty) };
}

function adaptTask(r: Row): Of<"tasks"> {
  return {
    id: text(r.id), title: text(r.title), category: r.category as Of<"tasks">["category"], bucket: r.bucket as Of<"tasks">["bucket"],
    dueDate: text(r.dueDate), done: r.done === true, projectId: textOrNull(r.projectId), blockId: textOrNull(r.blockId),
    phone: textOrNull(r.phone), assigneeId: text(r.assigneeId), mine: r.mine === true,
  };
}

function adaptPayroll(r: Row): Of<"payroll"> {
  return {
    id: text(r.id), employeeId: text(r.employeeId), period: text(r.period), baseSalary: num(r.baseSalary), bonus: num(r.bonus),
    advance: num(r.advance), deduction: num(r.deduction), paid: r.paid === true,
  };
}

function adaptRule(r: Row): Of<"rules"> {
  return {
    id: text(r.id), eventType: r.eventType as Of<"rules">["eventType"], thresholdUsd: r.thresholdUsd === null || r.thresholdUsd === undefined ? null : num(r.thresholdUsd),
    notifyInApp: r.notifyInApp === true, notifyWhatsapp: r.notifyWhatsapp === true, notifyTelegram: r.notifyTelegram === true, active: r.active === true,
  };
}

function adaptAudit(r: Row): Of<"audit"> {
  return {
    id: text(r.id), at: text(r.at), actor: text(r.actor), action: text(r.action), entity: text(r.entity), entityId: text(r.entityId),
    reason: r.reason === null || r.reason === undefined ? null : text(r.reason),
  };
}

// healthChecked: the caller already pinged /health (login) or the slice is live (refetch after a write), so skip the extra round trip.
// Notifications are created server-side too (overdue scan, other users' actions), so the list is refreshed while a tab is visible.
let notificationPoll: ReturnType<typeof setInterval> | null = null;
function startNotificationPoll() {
  if (notificationPoll || typeof window === "undefined") return;
  notificationPoll = setInterval(async () => {
    if (!slice || !getToken() || dirty.has("notifications") || document.visibilityState !== "visible") return;
    try {
      const next = (await apiGet<Row[]>("/notifications")).map(adaptNotification);
      const sig = (list: { id: string; read: boolean }[]) => list.map((item) => `${item.id}${item.read ? 1 : 0}`).join();
      if (slice && sig(next) !== sig(slice.notifications ?? [])) {
        slice = { ...slice, notifications: next };
        bump();
      }
    } catch {
      // the next tick retries; a failed read never changes what is shown
    }
  }, 30_000);
}

export async function hydrate(healthChecked = false): Promise<void> {
  if (!getToken() || !(healthChecked || slice || (await apiHealthy()))) {
    console.info("[wedom] data source: demo (API unavailable or not signed in)");
    return;
  }
  try {
    const [clients, leads, notifications, cash, payments, projects, units, contracts, schedule, warehouse, housing, users, employees, construction, assets, counterparties, tasks, audit, payroll, settings, portalSessions] =
      await Promise.all([
        apiGet<Row[]>("/clients"),
        apiGet<Row[]>("/leads"),
        apiGet<Row[]>("/notifications"),
        apiGet<{ accounts: Row[]; categories: Row[]; transactions: Row[]; rates: Row[] }>("/cash"),
        apiGet<Row[]>("/payments"),
        apiGet<Row[]>("/projects"),
        apiGet<Row[]>("/units"),
        apiGet<Row[]>("/contracts"),
        apiGet<Row[]>("/schedule-items"),
        apiGet<{ stocks: Row[]; invoices: Row[]; requisitions: Row[] }>("/warehouse"),
        apiGet<{ charges: Row[]; requests: Row[] }>("/housing"),
        apiGet<Row[]>("/users"),
        apiGet<Row[]>("/employees"),
        apiGet<Row[]>("/construction"),
        apiGet<Row[]>("/assets"),
        apiGet<Row[]>("/counterparties"),
        apiGet<Row[]>("/tasks"),
        apiGet<Row[]>("/audit-log"),
        apiGet<Row[]>("/payroll"),
        apiGet<{ modules: Record<string, boolean>; rules: Row[]; smsTemplates: Row[] }>("/settings"),
        apiGet<Row[]>("/portal/sessions"),
      ]);
    const demoAccounts = demoStore.getState().accounts;
    slice = {
      clients: clients.map(adaptClient),
      leads: leads.map(adaptLead),
      notifications: notifications.map(adaptNotification),
      accounts: cash.accounts.map((a) => ({
        id: text(a.id), name: text(a.name), type: a.type as Of<"accounts">["type"], currency: a.currency as Of<"accounts">["currency"],
        balance: num(a.balance), cashierIds: demoAccounts.find((d) => d.id === text(a.id))?.cashierIds ?? [],
      })),
      categories: cash.categories.map((x) => ({ id: text(x.id), kind: x.kind as "income" | "expense", name: text(x.name), parentId: textOrNull(x.parentId) })),
      cashTx: cash.transactions.map(adaptCashTx),
      rates: cash.rates.map((x) => ({
        id: text(x.id), effectiveFrom: text(x.effectiveFrom), buyUsdToTjs: num(x.buyUsdToTjs), sellTjsToUsd: num(x.sellTjsToUsd), createdBy: text(x.createdBy),
      })),
      payments: payments.map(adaptPayment),
      projects: projects.map(adaptProject),
      blocks: projects.flatMap((p) => list(p.blocks)).map(adaptBlock),
      units: units.map(adaptUnit),
      contracts: contracts.map(adaptContract),
      scheduleItems: schedule.map(adaptSchedule),
      stocks: warehouse.stocks.map(adaptStock),
      invoices: warehouse.invoices.map(adaptInvoice),
      requisitions: warehouse.requisitions.map(adaptRequisition),
      housingCharges: housing.charges.map((x) => ({
        id: text(x.id), unitId: text(x.unitId), period: text(x.period), areaSqm: num(x.areaSqm), tariffPerSqm: num(x.tariffPerSqm), charged: num(x.charged), paid: num(x.paid),
      })),
      housingRequests: housing.requests.map((x) => ({
        id: text(x.id), unitId: text(x.unitId), at: text(x.at), author: text(x.author), phone: text(x.phone), text: text(x.text), status: x.status as "open" | "done",
      })),
      users: users.map(adaptUser),
      employees: employees.map(adaptEmployee),
      construction: construction.map(adaptConstruction),
      assets: assets.map(adaptAsset),
      counterparties: counterparties.map(adaptCounterparty),
      tasks: tasks.map(adaptTask),
      audit: audit.map(adaptAudit),
      payroll: payroll.map(adaptPayroll),
      portalSessions: portalSessions.map((x) => ({ clientId: text(x.clientId), lastSeen: text(x.lastSeen), devices: num(x.devices) })),
      modules: settings.modules,
      rules: settings.rules.map(adaptRule),
      smsTemplates: settings.smsTemplates.map((x) => ({ id: text(x.id), name: text(x.name), channel: x.channel as "sms" | "whatsapp", body: text(x.body) })),
    };
    startNotificationPoll();
    if (!announced) {
      announced = true;
      console.info("[wedom] data source: api (18 read groups); writes: api for covered actions, demo fallback");
    }
    bump();
  } catch {
    slice = null;
    bump();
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
    await hydrate(true);
  } catch {
    console.info("[wedom] data source: demo (API login failed)");
  }
}

function markDirty(domains: DomainKey[]) {
  if (!slice) return;
  let changed = false;
  for (const domain of domains) {
    if (!dirty.has(domain)) {
      dirty.add(domain);
      changed = true;
    }
  }
  if (changed) {
    console.info(`[wedom] local write: ${domains.join(", ")} now served from demo data`);
    bump();
  }
}

const D = {
  cashEffects: ["cash", "notifications"] as DomainKey[],
  contractEffects: ["payments", "cash", "contracts", "structure", "notifications"] as DomainKey[],
};

// Demo actions that change data held in an API slice -> domains they touch.
const TOUCHES: Partial<Record<keyof DemoStore, DomainKey[]>> = {
  markNotificationRead: ["notifications"], markAllRead: ["notifications"],
  toggleTask: ["tasks"], addTask: ["tasks"], moveTask: ["tasks"],
  addLead: ["leads"], moveLead: ["leads"], addClient: ["clients"], closePortalSession: ["clients"],
  bookUnit: ["structure"], importUnits: ["structure"], addUnit: ["structure"], addProject: ["structure"], addBlock: ["structure"],
  setPlannedBudget: ["structure"], setFacadeImage: ["structure"], setShowProgress: ["structure"],
  verifyBlock: ["structure", "notifications"], updateConstruction: ["construction", "structure"],
  createContract: ["contracts", "structure", "payments", "cash"],
  postCash: D.cashEffects, payPayroll: ["payroll", "cash"], addExchangeRate: ["cash", "audit"], addAccount: ["cash"], addCategory: ["cash"],
  addRequisition: ["warehouse"], issueRequisition: ["warehouse"], cancelRequisition: ["warehouse"], postInvoice: ["warehouse"],
  addAsset: ["assets"], addCounterparty: ["counterparties"],
  accrueHousing: ["housing"], payHousing: ["housing"], addHousingRequest: ["housing"], closeHousingRequest: ["housing"],
  addUser: ["people"], addEmployee: ["people"],
  toggleModule: ["settings"], toggleRule: ["settings"], setRuleThreshold: ["settings"], addSmsTemplate: ["settings"],
};

// Writes routed to the API (see wrap) when all domains they touch are still API-backed:
// liquidations, postPayment, addClient, addLead, moveLead, notifications read, bookUnit, createContract, postCash,
// addExchangeRate, addAccount, addCategory, requisitions, postInvoice, counterparties, assets, housing, payroll,
// addEmployee, addUser, tasks, construction, projects/blocks/units, facade, settings (modules, rules, sms templates).
const CONTRACT_DOMAINS: DomainKey[] = ["contracts", "structure", "payments", "cash", "audit"];

// Actions routed to the API when all domains they touch are still API-backed.
const ROUTED = {
  liquidatePayment: { domains: [...D.contractEffects, "audit"] as DomainKey[], path: (id: string) => `/payments/${id}/liquidate` },
  liquidateCash: { domains: ["cash", "audit", "notifications"] as DomainKey[], path: (id: string) => `/cash/${id}/liquidate` },
  liquidateInvoice: { domains: ["warehouse", "audit", "notifications"] as DomainKey[], path: (id: string) => `/invoices/${id}/liquidate` },
} as const;

const inflight = new Set<string>();
let announced = false;

function canRoute(domains: DomainKey[]): boolean {
  return Boolean(slice) && Boolean(getToken()) && domains.every((domain) => !dirty.has(domain));
}

function routed(key: string, domains: DomainKey[], call: () => Promise<unknown>, local: () => void) {
  if (!canRoute(domains)) {
    markDirty(domains);
    local();
    return;
  }
  if (inflight.has(key)) return;
  inflight.add(key);
  void call()
    .then(() => hydrate())
    .catch(() => {
      console.info(`[wedom] API write failed (${key}), applying locally`);
      markDirty(domains);
      local();
    })
    .finally(() => inflight.delete(key));
}

function wrap(store: DemoStore): DemoStore {
  const out = { ...store } as Record<string, unknown>;
  for (const [key, domains] of Object.entries(TOUCHES) as [keyof DemoStore, DomainKey[]][]) {
    const fn = store[key] as (...args: unknown[]) => unknown;
    out[key] = (...args: unknown[]) => {
      markDirty(domains);
      return fn(...args);
    };
  }
  out.liquidatePayment = (id: string, reason: string) =>
    routed(`liquidatePayment:${id}`, ROUTED.liquidatePayment.domains, () => apiPost(ROUTED.liquidatePayment.path(id), { reason }), () => store.liquidatePayment(id, reason));
  out.liquidateCash = (id: string, reason: string) =>
    routed(`liquidateCash:${id}`, ROUTED.liquidateCash.domains, () => apiPost(ROUTED.liquidateCash.path(id), { reason }), () => store.liquidateCash(id, reason));
  out.liquidateInvoice = (id: string, reason: string) =>
    routed(`liquidateInvoice:${id}`, ROUTED.liquidateInvoice.domains, () => apiPost(ROUTED.liquidateInvoice.path(id), { reason }), () => store.liquidateInvoice(id, reason));
  out.postPayment = (input: Parameters<DemoStore["postPayment"]>[0]) =>
    routed(`postPayment:${input.contractId}:${input.paidAt}:${input.amount}`, D.contractEffects, () => apiPost("/payments", input), () => store.postPayment(input));
  const current = <K extends keyof DemoState>(key: K): DemoState[K] => (active?.[key] ?? store.getState()[key]) as DemoState[K];
  const send = (key: string, domains: DomainKey[], path: string, body: unknown, local: () => void) =>
    routed(key, domains, () => apiPost(path, body), local);

  out.addClient = (input: Parameters<DemoStore["addClient"]>[0]) => {
    if (!canRoute(["clients"])) {
      markDirty(["clients"]);
      return store.addClient(input);
    }
    const clients = current("clients");
    const clash = clients.some((c) => c.phone === input.phone) || (input.passportSeries && clients.some((c) => c.passportSeries === input.passportSeries));
    if (clash) return { ok: false as const, reason: "Клиент с таким телефоном или паспортом уже есть" };
    send(`addClient:${input.phone}`, ["clients"], "/clients", input, () => void store.addClient(input));
    return { ok: true as const };
  };
  out.addLead = (input: Parameters<DemoStore["addLead"]>[0]) =>
    send(`addLead:${JSON.stringify(input)}`, ["leads"], "/leads", input, () => store.addLead(input));
  out.moveLead = (id: string, stage: string) =>
    send(`moveLead:${id}:${stage}`, ["leads"], `/leads/${id}/stage`, { stage }, () => store.moveLead(id, stage as Parameters<DemoStore["moveLead"]>[1]));
  out.markNotificationRead = (id: string) =>
    send(`markNotificationRead:${id}`, ["notifications"], `/notifications/${id}/read`, {}, () => store.markNotificationRead(id));
  out.markAllRead = () => send("markAllRead", ["notifications"], "/notifications/read-all", {}, () => store.markAllRead());
  out.bookUnit = (unitId: string) => send(`bookUnit:${unitId}`, ["structure"], `/units/${unitId}/book`, {}, () => store.bookUnit(unitId));
  out.createContract = (input: Parameters<DemoStore["createContract"]>[0]) => {
    if (!canRoute(CONTRACT_DOMAINS)) {
      markDirty(CONTRACT_DOMAINS);
      return store.createContract(input);
    }
    const unit = current("units").find((row) => row.id === input.unitId);
    const client = current("clients").find((row) => row.id === input.clientId);
    if (!unit || !client) return null;
    // Same id the API (and demoStore) derive from the unit, so the caller can use it right away.
    send(`createContract:${input.unitId}`, CONTRACT_DOMAINS, "/contracts", input, () => void store.createContract(input));
    return `ct-new-${unit.id}`;
  };
  out.postCash = (input: Parameters<DemoStore["postCash"]>[0]) =>
    send(`postCash:${JSON.stringify(input)}`, ["cash", "notifications"], "/cash", input, () => store.postCash(input));
  out.addExchangeRate = (buyUsdToTjs: number) =>
    send(`addExchangeRate:${buyUsdToTjs}`, ["cash", "audit"], "/cash/rates", { buyUsdToTjs }, () => store.addExchangeRate(buyUsdToTjs));
  out.addAccount = (input: Parameters<DemoStore["addAccount"]>[0]) =>
    send(`addAccount:${JSON.stringify(input)}`, ["cash"], "/cash/accounts", input, () => store.addAccount(input));
  out.addCategory = (input: Parameters<DemoStore["addCategory"]>[0]) =>
    send(`addCategory:${JSON.stringify(input)}`, ["cash"], "/cash/categories", input, () => store.addCategory(input));
  out.addRequisition = (input: Parameters<DemoStore["addRequisition"]>[0]) =>
    send(`addRequisition:${JSON.stringify(input)}`, ["warehouse"], "/warehouse/requisitions", input, () => store.addRequisition(input));
  out.issueRequisition = (id: string) =>
    send(`issueRequisition:${id}`, ["warehouse"], `/warehouse/requisitions/${id}/issue`, {}, () => store.issueRequisition(id));
  out.cancelRequisition = (id: string) =>
    send(`cancelRequisition:${id}`, ["warehouse"], `/warehouse/requisitions/${id}/cancel`, {}, () => store.cancelRequisition(id));
  out.postInvoice = (input: Parameters<DemoStore["postInvoice"]>[0]) =>
    send(`postInvoice:${JSON.stringify(input)}`, ["warehouse"], "/invoices", input, () => store.postInvoice(input));
  out.addCounterparty = (input: Parameters<DemoStore["addCounterparty"]>[0]) =>
    send(`addCounterparty:${JSON.stringify(input)}`, ["counterparties"], "/counterparties", input, () => store.addCounterparty(input));
  out.addAsset = (input: Parameters<DemoStore["addAsset"]>[0]) =>
    send(`addAsset:${JSON.stringify(input)}`, ["assets"], "/assets", input, () => store.addAsset(input));
  out.accrueHousing = (period: string, tariff: number) =>
    send(`accrueHousing:${period}`, ["housing"], "/housing/accrue", { period, tariff }, () => store.accrueHousing(period, tariff));
  out.payHousing = (chargeId: string, amount: number) =>
    send(`payHousing:${chargeId}:${amount}`, ["housing"], `/housing/charges/${chargeId}/pay`, { amount }, () => store.payHousing(chargeId, amount));
  out.addHousingRequest = (input: Parameters<DemoStore["addHousingRequest"]>[0]) =>
    send(`addHousingRequest:${JSON.stringify(input)}`, ["housing"], "/housing/requests", input, () => store.addHousingRequest(input));
  out.closeHousingRequest = (id: string) =>
    send(`closeHousingRequest:${id}`, ["housing"], `/housing/requests/${id}/close`, {}, () => store.closeHousingRequest(id));
  out.payPayroll = (rowId: string) =>
    send(`payPayroll:${rowId}`, ["payroll", "cash"], `/payroll/${rowId}/pay`, {}, () => store.payPayroll(rowId));
  out.addEmployee = (input: Parameters<DemoStore["addEmployee"]>[0]) =>
    send(`addEmployee:${JSON.stringify(input)}`, ["people"], "/employees", input, () => store.addEmployee(input));
  out.addUser = (input: Parameters<DemoStore["addUser"]>[0]) => {
    if (!canRoute(["people"])) {
      markDirty(["people"]);
      return store.addUser(input);
    }
    const email = input.email.trim().toLowerCase();
    if (!input.fullName.trim() || !email.includes("@")) return { ok: false as const, reason: "Нужны ФИО и почта" };
    if (current("users").some((user) => user.email.toLowerCase() === email)) return { ok: false as const, reason: "Такая почта уже есть" };
    send(`addUser:${email}`, ["people"], "/users", input, () => void store.addUser(input));
    return { ok: true as const };
  };
  const encode = encodeURIComponent;
  out.toggleTask = (id: string) => send(`toggleTask:${id}`, ["tasks"], `/tasks/${encode(id)}/toggle`, {}, () => store.toggleTask(id));
  out.moveTask = (id: string, bucket: Parameters<DemoStore["moveTask"]>[1]) =>
    send(`moveTask:${id}:${bucket}`, ["tasks"], `/tasks/${encode(id)}/bucket`, { bucket }, () => store.moveTask(id, bucket));
  out.addTask = (input: Parameters<DemoStore["addTask"]>[0]) =>
    send(`addTask:${JSON.stringify(input)}`, ["tasks"], "/tasks", input, () => store.addTask(input));
  out.updateConstruction = (id: string, progressPct: number) =>
    send(`updateConstruction:${id}:${progressPct}`, ["construction", "structure"], `/construction/${encode(id)}/progress`, { progressPct }, () => store.updateConstruction(id, progressPct));
  out.verifyBlock = (blockId: string) =>
    send(`verifyBlock:${blockId}`, ["structure", "notifications"], `/projects/blocks/${encode(blockId)}/verify`, {}, () => store.verifyBlock(blockId));
  out.setShowProgress = (blockId: string, value: boolean) =>
    send(`setShowProgress:${blockId}:${value}`, ["structure"], `/projects/blocks/${encode(blockId)}/show-progress`, { value }, () => store.setShowProgress(blockId, value));
  out.setPlannedBudget = (blockId: string, plannedBudgetTjs: number) =>
    send(`setPlannedBudget:${blockId}:${plannedBudgetTjs}`, ["structure"], `/projects/blocks/${encode(blockId)}/planned-budget`, { plannedBudgetTjs }, () => store.setPlannedBudget(blockId, plannedBudgetTjs));
  out.addProject = (input: Parameters<DemoStore["addProject"]>[0]) =>
    send(`addProject:${JSON.stringify(input)}`, ["structure"], "/projects", input, () => store.addProject(input));
  out.addBlock = (input: Parameters<DemoStore["addBlock"]>[0]) =>
    send(`addBlock:${JSON.stringify(input)}`, ["structure"], `/projects/${encode(input.projectId)}/blocks`, { name: input.name, floors: input.floors, entrances: input.entrances }, () => store.addBlock(input));
  out.addUnit = (input: Parameters<DemoStore["addUnit"]>[0]) =>
    send(`addUnit:${JSON.stringify(input)}`, ["structure"], "/units", input, () => store.addUnit(input));
  out.toggleModule = (key: string, enabled: boolean) =>
    send(`toggleModule:${key}:${enabled}`, ["settings"], `/settings/modules/${encode(key)}`, { enabled }, () => store.toggleModule(key, enabled));
  out.toggleRule = (id: string, active: boolean) =>
    send(`toggleRule:${id}:${active}`, ["settings"], `/settings/rules/${encode(id)}`, { active }, () => store.toggleRule(id, active));
  out.setRuleThreshold = (id: string, thresholdUsd: number) =>
    send(`setRuleThreshold:${id}:${thresholdUsd}`, ["settings"], `/settings/rules/${encode(id)}`, { thresholdUsd }, () => store.setRuleThreshold(id, thresholdUsd));
  out.addSmsTemplate = (input: Parameters<DemoStore["addSmsTemplate"]>[0]) =>
    send(`addSmsTemplate:${JSON.stringify(input)}`, ["settings"], "/settings/sms-templates", input, () => store.addSmsTemplate(input));
  out.setFacadeImage = (blockId: string, dataUrl: string | null) => {
    if (!canRoute(["structure"])) {
      markDirty(["structure"]);
      return store.setFacadeImage(blockId, dataUrl);
    }
    if (dataUrl && dataUrl.length > 1_500_000) return { ok: false as const, reason: "Файл больше 1,5 МБ. Сожмите рендер." };
    if (!current("blocks").some((block) => block.id === blockId)) return { ok: false as const, reason: "Блок не найден" };
    send(`setFacadeImage:${blockId}`, ["structure"], `/projects/blocks/${encode(blockId)}/facade`, { dataUrl }, () => void store.setFacadeImage(blockId, dataUrl));
    return { ok: true as const };
  };
  out.importUnits = (input: Parameters<DemoStore["importUnits"]>[0]) => {
    if (!canRoute(["structure"])) {
      markDirty(["structure"]);
      return store.importUnits(input);
    }
    const block = current("blocks").find((row) => row.id === input.blockId);
    if (!block) return { added: 0, skipped: 0 };
    const seen = new Set(current("units").filter((unit) => unit.blockId === block.id).map((unit) => unit.unitNumber.trim()));
    let added = 0;
    let skipped = 0;
    for (const row of input.rows) {
      const number = row.unitNumber.trim();
      if (!number || row.areaSqm <= 0 || seen.has(number)) skipped += 1;
      else {
        seen.add(number);
        added += 1;
      }
    }
    send(`importUnits:${block.id}:${input.rows.length}`, ["structure"], "/units/import", input, () => void store.importUnits(input));
    return { added, skipped };
  };
  out.closePortalSession = (clientId: string) =>
    send(`closePortalSession:${clientId}`, ["clients"], `/portal/sessions/${encodeURIComponent(clientId)}/close`, {}, () => store.closePortalSession(clientId));
  out.login = (email: string) => {
    const result = store.login(email);
    if (result.ok) {
      dirty.clear();
      void connect(email);
    }
    return result;
  };
  out.logout = () => {
    announced = false;
    setToken(null);
    slice = null;
    dirty.clear();
    bump();
    store.logout();
  };
  out.reset = () => {
    // The database is not reset by this button, so after a reset the screens show pure demo data until the next login.
    store.reset();
    dirty.clear();
    slice = null;
    bump();
    console.info("[wedom] data source: demo (reset)");
  };
  return out as unknown as DemoStore;
}

export const syncedStore: DemoStore = wrap(demoStore);

// A reload keeps the tab's token (sessionStorage) but drops the in-memory slice: pick the API data up again once the page has loaded.
if (typeof window !== "undefined" && getToken()) {
  const restore = () => void hydrate();
  if (document.readyState === "complete") setTimeout(restore, 0);
  else window.addEventListener("load", restore, { once: true });
}
