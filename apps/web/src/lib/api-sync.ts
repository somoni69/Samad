"use client";

// Read slices come from the API per domain; a domain that could not be loaded stays on demoStore data.
// Writes go to the API whenever every domain they touch is API-backed. A refused write is reported with the
// server's reason and is NOT applied locally, so the screen never shows a change the database does not have.
import {
  demoStore,
  type ActionResult,
  type ContractResult,
  type DemoState,
  type DemoStore,
  type ImportResult,
} from "@wedom/shared";
import {
  API_URL,
  ApiError,
  apiChangePassword,
  apiDelete,
  apiGet,
  apiHealthy,
  apiLogin,
  apiLogout,
  apiMe,
  apiPatch,
  apiPost,
  hasSession,
  isSessionError,
  markSession,
  reasonOf,
  type PermissionMap,
} from "@/lib/api-client";
import { setProfileLicence } from "@/lib/licence";
import type { ApiProfile } from "@/lib/api-client";

/** Every fresh /auth/me also refreshes the licence, so «Обновить данные» picks up a change made in the admin panel. */
function rememberProfile(profile: ApiProfile): ApiProfile {
  setProfileLicence(profile);
  return profile;
}

type DomainKey =
  | "clients" | "leads" | "notifications" | "cash" | "payments" | "structure" | "contracts" | "warehouse"
  | "housing" | "payroll" | "settings" | "people" | "construction" | "assets" | "counterparties" | "tasks" | "audit";

/** Shown in the top bar when part of the screen is fed by demo data instead of the database. */
const DOMAIN_LABEL: Record<DomainKey, string> = {
  clients: "клиенты", leads: "лиды", notifications: "уведомления", cash: "касса", payments: "платежи",
  structure: "структура ЖК", contracts: "договоры", warehouse: "склад", housing: "квартплата", payroll: "ведомость",
  settings: "настройки", people: "сотрудники", construction: "стройка", assets: "имущество",
  counterparties: "контрагенты", tasks: "задачи", audit: "аудит",
};

const ok: ActionResult = { ok: true };
const fail = (reason: string): ActionResult => ({ ok: false, reason });

// Raw API rows -> DemoState shapes (extra DB fields such as tenantId are dropped, money is already numeric).
type Row = Record<string, unknown>;
type Of<K extends keyof DemoState> = DemoState[K] extends (infer T)[] ? T : never;
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const textOrNull = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const num = (value: unknown): number => (typeof value === "number" ? value : Number(value ?? 0));
const list = (value: unknown): Row[] => (Array.isArray(value) ? (value as Row[]) : []);

/** Rights are unknown until the server resolves them: then ask, and let the server answer. */
function mayView(modules: string | string[]): boolean {
  if (!permissions) return true;
  return (Array.isArray(modules) ? modules : [modules]).some((module) => permissions?.[module]?.includes("view"));
}

/**
 * One read of one domain. A request the role demonstrably may not make is skipped instead of sent — the rule
 * is the same `@RequirePermission` the API applies — and a refusal of a single endpoint never condemns the
 * whole domain: it can feed several sections, and the closed one simply stays empty.
 */
async function readAllowed<T>(path: string, modules: string | string[]): Promise<T | null> {
  if (!mayView(modules)) return null;
  try {
    return await apiGet<T>(path);
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return null;
    throw error;
  }
}

/** The read a domain cannot do without: refused means the domain is not available, so writes stay refused. */
/** Raised when a domain's essential read was refused by rights: no data, but nothing is broken either. */
class ReadRefused extends Error {}

function needed<T>(part: T | null, path: string): T {
  if (part === null) throw new ReadRefused(`${path}: доступ запрещён`);
  return part;
}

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
    liquidatedBy: textOrNull(r.liquidatedBy), liquidatedAt: textOrNull(r.liquidatedAt), cashTxId: textOrNull(r.cashTxId),
  };
}

function adaptCashTx(r: Row): Of<"cashTx"> {
  return {
    id: text(r.id), number: text(r.number), txDate: text(r.txDate), type: r.type as Of<"cashTx">["type"], accountId: text(r.accountId),
    counterAccountId: textOrNull(r.counterAccountId), projectId: textOrNull(r.projectId), categoryId: textOrNull(r.categoryId),
    contractId: textOrNull(r.contractId), counterpartyId: textOrNull(r.counterpartyId), currency: r.currency as Of<"cashTx">["currency"],
    amount: num(r.amount), exchangeRate: num(r.exchangeRate), amountUsd: num(r.amountUsd), amountTjs: num(r.amountTjs), balanceAfter: num(r.balanceAfter),
    counterBalanceAfter: r.counterBalanceAfter == null ? null : num(r.counterBalanceAfter),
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
    factStart: textOrNull(r.factStart), factEnd: textOrNull(r.factEnd), afterId: textOrNull(r.afterId),
    offsetDays: num(r.offsetDays ?? 0), note: textOrNull(r.note), costTjs: r.costTjs === undefined || r.costTjs === null ? null : num(r.costTjs),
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
    employeeName: textOrNull(r.employeeName), employeeSalaryTjs: r.employeeSalaryTjs === null || r.employeeSalaryTjs === undefined ? null : num(r.employeeSalaryTjs),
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

interface Group {
  domain: DomainKey;
  load: () => Promise<Partial<DemoState>>;
}

const GROUPS: Group[] = [
  {
    domain: "clients",
    load: async () => {
      // Кабинет покупателя — отдельное право: без него карточки клиентов всё равно должны грузиться.
      const [clients, sessions] = await Promise.all([readAllowed<Row[]>("/clients", "clients"), readAllowed<Row[]>("/portal/sessions", "client-portal")]);
      return {
        clients: needed(clients, "/clients").map(adaptClient),
        portalSessions: (sessions ?? []).map((x) => ({ clientId: text(x.clientId), lastSeen: text(x.lastSeen), devices: num(x.devices) })),
      };
    },
  },
  { domain: "leads", load: async () => ({ leads: needed(await readAllowed<Row[]>("/leads", "leads"), "/leads").map(adaptLead) }) },
  {
    domain: "notifications",
    load: async () => ({ notifications: needed(await readAllowed<Row[]>("/notifications", "notifications"), "/notifications").map(adaptNotification) }),
  },
  {
    domain: "cash",
    load: async () => {
      const cash = needed(await readAllowed<{ accounts: Row[]; categories: Row[]; transactions: Row[]; rates: Row[] }>("/cash", "cashbox"), "/cash");
      const demoAccounts = demoStore.getState().accounts;
      return {
        accounts: cash.accounts.map((a) => ({
          id: text(a.id), name: text(a.name), type: a.type as Of<"accounts">["type"], currency: a.currency as Of<"accounts">["currency"],
          balance: num(a.balance), cashierIds: demoAccounts.find((d) => d.id === text(a.id))?.cashierIds ?? [],
        })),
        categories: cash.categories.map((x) => ({ id: text(x.id), kind: x.kind as "income" | "expense", name: text(x.name), parentId: textOrNull(x.parentId) })),
        cashTx: cash.transactions.map(adaptCashTx),
        rates: cash.rates.map((x) => ({
          id: text(x.id), effectiveFrom: text(x.effectiveFrom), buyUsdToTjs: num(x.buyUsdToTjs), sellTjsToUsd: num(x.sellTjsToUsd), createdBy: text(x.createdBy),
        })),
      };
    },
  },
  { domain: "payments", load: async () => ({ payments: needed(await readAllowed<Row[]>("/payments", "income"), "/payments").map(adaptPayment) }) },
  {
    domain: "structure",
    load: async () => {
      // Один и тот же прав: и список ЖК, и шахматка живут на «Проектах» или «Шахматке».
      if (!mayView(["projects", "chess"])) throw new ReadRefused("/projects: доступ запрещён");
      const [projects, units] = await Promise.all([apiGet<Row[]>("/projects"), apiGet<Row[]>("/units")]);
      return {
        projects: projects.map(adaptProject),
        blocks: projects.flatMap((p) => list(p.blocks)).map(adaptBlock),
        units: units.map(adaptUnit),
      };
    },
  },
  {
    domain: "contracts",
    load: async () => {
      // Договоры и график платежей — соседние, но не одно и то же право: график живёт и у прораба нет, и наоборот.
      const [contracts, schedule] = await Promise.all([
        readAllowed<Row[]>("/contracts", "contracts"),
        readAllowed<Row[]>("/schedule-items", ["contracts", "schedule"]),
      ]);
      if (contracts === null && schedule === null) throw new ReadRefused("/contracts: доступ запрещён");
      return { contracts: (contracts ?? []).map(adaptContract), scheduleItems: (schedule ?? []).map(adaptSchedule) };
    },
  },
  {
    domain: "warehouse",
    load: async () => {
      const rows = needed(await readAllowed<{ stocks: Row[]; invoices: Row[]; requisitions: Row[] }>("/warehouse", "warehouse"), "/warehouse");
      return {
        stocks: rows.stocks.map(adaptStock),
        invoices: rows.invoices.map(adaptInvoice),
        requisitions: rows.requisitions.map(adaptRequisition),
      };
    },
  },
  {
    domain: "housing",
    load: async () => {
      const rows = needed(await readAllowed<{ charges: Row[]; requests: Row[]; owners?: Row[] }>("/housing", "housing"), "/housing");
      return {
        housingCharges: rows.charges.map((x) => ({
          id: text(x.id), unitId: text(x.unitId), period: text(x.period), areaSqm: num(x.areaSqm), tariffPerSqm: num(x.tariffPerSqm), charged: num(x.charged), paid: num(x.paid),
        })),
        housingRequests: rows.requests.map((x) => ({
          id: text(x.id), unitId: text(x.unitId), at: text(x.at), author: text(x.author), phone: text(x.phone), text: text(x.text), status: x.status as "open" | "done",
        })),
        housingOwners: (rows.owners ?? []).map((x) => ({ unitId: text(x.unitId), name: text(x.name), phone: text(x.phone) })),
      };
    },
  },
  { domain: "payroll", load: async () => ({ payroll: needed(await readAllowed<Row[]>("/payroll", "payroll"), "/payroll").map(adaptPayroll) }) },
  {
    domain: "settings",
    load: async () => {
      const rows = await apiGet<{ modules: Record<string, boolean>; rules: Row[]; smsTemplates: Row[] }>("/settings");
      return {
        modules: rows.modules,
        rules: rows.rules.map(adaptRule),
        smsTemplates: rows.smsTemplates.map((x) => ({ id: text(x.id), name: text(x.name), channel: x.channel as "sms" | "whatsapp", body: text(x.body) })),
      };
    },
  },
  {
    domain: "people",
    load: async () => {
      // Учётные записи и штат запрашивают разные права: роль вправе видеть одно и не видеть другого.
      const [users, employees] = await Promise.all([readAllowed<Row[]>("/users", "users"), readAllowed<Row[]>("/employees", "employees")]);
      if (users === null && employees === null) throw new ReadRefused("/users: доступ запрещён");
      return { users: (users ?? []).map(adaptUser), employees: (employees ?? []).map(adaptEmployee) };
    },
  },
  { domain: "construction", load: async () => ({ construction: needed(await readAllowed<Row[]>("/construction", "schedule"), "/construction").map(adaptConstruction) }) },
  { domain: "assets", load: async () => ({ assets: needed(await readAllowed<Row[]>("/assets", "assets"), "/assets").map(adaptAsset) }) },
  {
    domain: "counterparties",
    load: async () => ({ counterparties: needed(await readAllowed<Row[]>("/counterparties", "counterparties"), "/counterparties").map(adaptCounterparty) }),
  },
  { domain: "tasks", load: async () => ({ tasks: needed(await readAllowed<Row[]>("/tasks", "today"), "/tasks").map(adaptTask) }) },
  { domain: "audit", load: async () => ({ audit: needed(await readAllowed<Row[]>("/audit-log", "reports"), "/audit-log").map(adaptAudit) }) },
];

const GROUP_BY_DOMAIN = new Map(GROUPS.map((group) => [group.domain, group]));

/** Notification links are stored for /app; the same rows must point into /crm for the live shell. */
function withCrmNotificationHrefs(rows: DemoState["notifications"]): DemoState["notifications"] {
  if (!liveBase) return rows;
  return rows.map((item) => (item.href.startsWith("/app") ? { ...item, href: `/crm${item.href.slice("/app".length)}` } : item));
}

let slice: Partial<DemoState> | null = null;
let apiDomains = new Set<DomainKey>();
let missingDomains: DomainKey[] = [];
/** Domains that failed to load for a reason other than rights: the screen is showing less than the company has. */
let failedDomains: DomainKey[] = [];
let permissions: PermissionMap | null = null;
let version = 0;
const listeners = new Set<() => void>();

/**
 * The CRM runs on the same screens as the demo, but its base state holds only the signed-in
 * company and empty collections: nothing from the demo seed may leak into real data.
 */
let liveBase: DemoState | null = null;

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

export function activeSlice(): Partial<DemoState> | null {
  return slice;
}

export function setLiveBase(base: DemoState | null): void {
  liveBase = base;
  bump();
}

export function liveBaseState(): DemoState | null {
  return liveBase;
}

export function isLiveMode(): boolean {
  return liveBase !== null;
}

/** True while the screens are showing database data rather than the built-in demo state. */
export function isApiBacked(): boolean {
  return slice !== null || liveBase !== null;
}

/** Domains that stayed on demo data although a session exists; the shell warns about them. */
export function demoOnlyDomains(): string[] {
  return missingDomains.map((domain) => DOMAIN_LABEL[domain]);
}

/**
 * Sections whose data did not arrive for a reason other than rights. In the CRM an empty list then means
 * "could not load", not "the company has nothing" — the difference the user must not guess.
 */
export function unloadedDomains(): string[] {
  return failedDomains.map((domain) => DOMAIN_LABEL[domain]);
}

/** Rights the server resolved for this session; null in demo mode, where the local matrix decides. */
export function serverPermissions(): PermissionMap | null {
  return permissions;
}

// Notifications are created server-side too (overdue scan, other users' actions), so the list is refreshed while a tab is visible.
let notificationPoll: ReturnType<typeof setInterval> | null = null;
function startNotificationPoll() {
  if (notificationPoll || typeof window === "undefined") return;
  notificationPoll = setInterval(async () => {
    if (!apiDomains.has("notifications") || !hasSession() || document.visibilityState !== "visible") return;
    try {
      const next = withCrmNotificationHrefs((await apiGet<Row[]>("/notifications")).map(adaptNotification));
      const signature = (rows: { id: string; read: boolean }[]) => rows.map((item) => `${item.id}${item.read ? 1 : 0}`).join();
      if (slice && signature(next) !== signature(slice.notifications ?? [])) {
        slice = { ...slice, notifications: next };
        bump();
      }
    } catch {
      // the next tick retries; a failed read never changes what is shown
    }
  }, 30_000);
}

/** Loads every domain this session may read; a domain that refuses or fails stays empty in the CRM and on demo data in /app. */
export async function hydrate(healthChecked = false, knownProfile?: { permissions?: PermissionMap }): Promise<void> {
  if (!hasSession()) return;
  if (!healthChecked && !slice && !(await apiHealthy())) return;
  // Rights first: they decide which reads are worth sending at all.
  if (knownProfile) {
    permissions = knownProfile.permissions ?? null;
  } else {
    try {
      permissions = rememberProfile(await apiMe()).permissions ?? null;
    } catch {
      permissions = null;
    }
  }
  const results = await Promise.all(
    GROUPS.map(async (group) => {
      try {
        return { domain: group.domain, part: await group.load(), refused: false };
      } catch (error) {
        if (isSessionError(error)) markSession(false);
        // A refusal is this role not being allowed to read; anything else is a real failure worth reporting.
        const refused = error instanceof ReadRefused || (error instanceof ApiError && error.status === 403);
        return { domain: group.domain, part: null, refused };
      }
    }),
  );
  const next: Partial<DemoState> = {};
  const loaded = new Set<DomainKey>();
  const missing: DomainKey[] = [];
  const failed: DomainKey[] = [];
  for (const result of results) {
    if (!result.part) {
      missing.push(result.domain);
      if (!result.refused) failed.push(result.domain);
      continue;
    }
    Object.assign(next, result.part);
    loaded.add(result.domain);
  }
  if (next.notifications) next.notifications = withCrmNotificationHrefs(next.notifications);
  slice = loaded.size > 0 ? next : null;
  apiDomains = loaded;
  missingDomains = slice ? missing : [];
  failedDomains = slice ? failed : [];
  if (loaded.size > 0) startNotificationPoll();
  bump();
}

/**
 * After a successful write only the domains it touched are re-read, plus notifications and audit,
 * which the server can add on its own. A failed slice keeps its previous value instead of blanking.
 */
async function hydrateDomains(domains: DomainKey[]): Promise<void> {
  if (!hasSession()) return;
  if (!slice) {
    await hydrate(true);
    return;
  }
  const wanted = [...new Set<DomainKey>([...domains, "notifications", "audit"])].filter((domain) => apiDomains.has(domain));
  if (wanted.length === 0) return;
  const updates: Partial<DemoState> = {};
  await Promise.all(
    wanted.map(async (domain) => {
      const group = GROUP_BY_DOMAIN.get(domain);
      if (!group) return;
      try {
        const part = await group.load();
        if (part.notifications) part.notifications = withCrmNotificationHrefs(part.notifications);
        Object.assign(updates, part);
      } catch (error) {
        if (isSessionError(error)) markSession(false);
      }
    }),
  );
  // Merge into the latest slice: a parallel write may have refreshed another domain while this one was in flight.
  slice = { ...(slice ?? {}), ...updates };
  if (wanted.includes("people") || wanted.includes("settings")) {
    try {
      permissions = rememberProfile(await apiMe()).permissions ?? null;
    } catch {
      // Keep the current rights; the next full refresh will reconcile them.
    }
  }
  startNotificationPoll();
  bump();
}

/** Re-reads one or more domains after a live-only write that has no matching demo action. */
export async function refreshDomains(domains: DomainKey[]): Promise<void> {
  await hydrateDomains(domains);
}

const inflight = new Set<string>();

/** Re-reads the rights the server resolved for this session; needed right after the matrix is saved. */
export async function refreshPermissions(): Promise<void> {
  if (!hasSession()) return;
  try {
    permissions = rememberProfile(await apiMe()).permissions ?? null;
  } catch {
    permissions = null;
  }
  bump();
}

function canRoute(domains: DomainKey[]): boolean {
  return Boolean(slice) && hasSession() && domains.every((domain) => apiDomains.has(domain));
}

/**
 * One write: to the API when the data it touches is database-backed, otherwise to the demo store.
 * The CRM never falls back to demo mutations: an unreachable section refuses the write and says so.
 * A server refusal is returned as-is and nothing is changed locally.
 */
function write(
  key: string,
  domains: DomainKey[],
  api: (() => Promise<unknown>) | null,
  local: () => ActionResult | Promise<ActionResult>,
): Promise<ActionResult> {
  if (!api || !canRoute(domains)) {
    return Promise.resolve(isLiveMode() ? fail("Раздел сейчас недоступен. Обновите страницу и повторите.") : local());
  }
  if (inflight.has(key)) return Promise.resolve(fail("Операция уже выполняется, дождитесь результата"));
  inflight.add(key);
  return api()
    .then(() => hydrateDomains(domains))
    .then(() => ok)
    .catch((error) => {
      if (isSessionError(error)) markSession(false);
      return fail(reasonOf(error));
    })
    .finally(() => inflight.delete(key));
}

const CASH_DOMAINS: DomainKey[] = ["cash", "notifications"];
const CONTRACT_DOMAINS: DomainKey[] = ["contracts", "structure", "payments", "cash", "notifications"];

function wrap(store: DemoStore): DemoStore {
  const out = { ...store } as Record<string, unknown>;
  const baseState = (): DemoState => liveBase ?? store.getState();
  const current = <K extends keyof DemoState>(key: K): DemoState[K] => (slice?.[key] ?? baseState()[key]) as DemoState[K];

  // Screens that read a just-written row back must see the database copy, not the demo one.
  out.getState = () => (slice ? ({ ...baseState(), ...slice } as DemoState) : baseState());

  out.markNotificationRead = (id: string) =>
    write(`markNotificationRead:${id}`, ["notifications"], () => apiPost(`/notifications/${encodeURIComponent(id)}/read`, {}), () => store.markNotificationRead(id));
  out.markAllRead = () => write("markAllRead", ["notifications"], () => apiPost("/notifications/read-all", {}), () => store.markAllRead());
  out.clearReadNotifications = () =>
    write("clearReadNotifications", ["notifications"], () => apiPost("/notifications/clear-read", {}), () => store.clearReadNotifications());

  out.toggleTask = (id: string) =>
    write(`toggleTask:${id}`, ["tasks"], () => apiPost(`/tasks/${encodeURIComponent(id)}/toggle`, {}), () => store.toggleTask(id));
  out.moveTask = (id: string, bucket: Parameters<DemoStore["moveTask"]>[1]) =>
    write(`moveTask:${id}:${bucket}`, ["tasks"], () => apiPost(`/tasks/${encodeURIComponent(id)}/bucket`, { bucket }), () => store.moveTask(id, bucket));
  out.addTask = (input: Parameters<DemoStore["addTask"]>[0]) => write("addTask", ["tasks"], () => apiPost("/tasks", input), () => store.addTask(input));
  out.assignTask = (id: string, assigneeId: string) =>
    write(`assignTask:${id}:${assigneeId}`, ["tasks"], () => apiPost(`/tasks/${encodeURIComponent(id)}/assignee`, { assigneeId }), () => store.assignTask(id, assigneeId));
  out.editTask = (id: string, input: Parameters<DemoStore["editTask"]>[1]) =>
    write(`editTask:${id}`, ["tasks"], () => apiPatch(`/tasks/${encodeURIComponent(id)}`, input), () => store.editTask(id, input));
  out.removeTask = (id: string) =>
    write(`removeTask:${id}`, ["tasks"], () => apiDelete(`/tasks/${encodeURIComponent(id)}`), () => store.removeTask(id));

  out.addLead = (input: Parameters<DemoStore["addLead"]>[0]) => write("addLead", ["leads"], () => apiPost("/leads", input), () => store.addLead(input));
  out.updateLead = (id: string, input: Parameters<DemoStore["updateLead"]>[1]) =>
    write(`updateLead:${id}`, ["leads"], () => apiPatch(`/leads/${encodeURIComponent(id)}`, input), () => store.updateLead(id, input));
  out.deleteLead = (id: string) => write(`deleteLead:${id}`, ["leads"], () => apiDelete(`/leads/${encodeURIComponent(id)}`), () => store.deleteLead(id));
  out.moveLead = (id: string, stage: string) =>
    write(`moveLead:${id}:${stage}`, ["leads"], () => apiPost(`/leads/${encodeURIComponent(id)}/stage`, { stage }), () => store.moveLead(id, stage as Parameters<DemoStore["moveLead"]>[1]));

  out.addClient = (input: Parameters<DemoStore["addClient"]>[0]) => {
    const clash = current("clients").some((client) => client.phone === input.phone)
      || (input.passportSeries !== "" && current("clients").some((client) => client.passportSeries === input.passportSeries));
    if (clash) return Promise.resolve(fail("Клиент с таким телефоном или паспортом уже есть"));
    return write("addClient", ["clients"], () => apiPost("/clients", input), () => store.addClient(input));
  };
  out.updateClient = (id: string, input: Parameters<DemoStore["updateClient"]>[1]) => {
    const clash = current("clients").some(
      (client) => client.id !== id && (client.phone === input.phone || (input.passportSeries !== "" && client.passportSeries === input.passportSeries)),
    );
    if (clash) return Promise.resolve(fail("Клиент с таким телефоном или паспортом уже есть"));
    return write(`updateClient:${id}`, ["clients"], () => apiPatch(`/clients/${encodeURIComponent(id)}`, input), () => store.updateClient(id, input));
  };
  out.deleteClient = (id: string) => write(`deleteClient:${id}`, ["clients"], () => apiDelete(`/clients/${encodeURIComponent(id)}`), () => store.deleteClient(id));
  out.closePortalSession = (clientId: string) =>
    write(`closePortalSession:${clientId}`, ["clients"], () => apiPost(`/portal/sessions/${encodeURIComponent(clientId)}/close`, {}), () => store.closePortalSession(clientId));
  out.issuePortalAccess = async (clientId: string) => {
    if (!canRoute(["clients"])) {
      return isLiveMode()
        ? { ok: false as const, reason: "Раздел сейчас недоступен. Обновите страницу и повторите." }
        : store.issuePortalAccess(clientId);
    }
    try {
      const result = await apiPost<{ code?: string }>(`/portal/clients/${encodeURIComponent(clientId)}/access`, {});
      await hydrate(true);
      return { ok: true as const, code: typeof result.code === "string" ? result.code : null };
    } catch (error) {
      if (isSessionError(error)) markSession(false);
      return { ok: false as const, reason: reasonOf(error) };
    }
  };

  out.bookUnit = (unitId: string) => write(`bookUnit:${unitId}`, ["structure"], () => apiPost(`/units/${encodeURIComponent(unitId)}/book`, {}), () => store.bookUnit(unitId));
  out.addProject = (input: Parameters<DemoStore["addProject"]>[0]) => write("addProject", ["structure"], () => apiPost("/projects", input), () => store.addProject(input));
  out.addBlock = (input: Parameters<DemoStore["addBlock"]>[0]) =>
    write("addBlock", ["structure"], () => apiPost(`/projects/${encodeURIComponent(input.projectId)}/blocks`, { name: input.name, floors: input.floors, entrances: input.entrances }), () => store.addBlock(input));
  out.addUnit = (input: Parameters<DemoStore["addUnit"]>[0]) => write("addUnit", ["structure"], () => apiPost("/units", input), () => store.addUnit(input));
  out.setPlannedBudget = (blockId: string, plannedBudgetTjs: number) =>
    write(`setPlannedBudget:${blockId}`, ["structure"], () => apiPost(`/projects/blocks/${encodeURIComponent(blockId)}/planned-budget`, { plannedBudgetTjs }), () => store.setPlannedBudget(blockId, plannedBudgetTjs));
  out.setShowProgress = (blockId: string, value: boolean) =>
    write(`setShowProgress:${blockId}`, ["structure"], () => apiPost(`/projects/blocks/${encodeURIComponent(blockId)}/show-progress`, { value }), () => store.setShowProgress(blockId, value));
  out.verifyBlock = (blockId: string) =>
    write(`verifyBlock:${blockId}`, ["structure", "notifications"], () => apiPost(`/projects/blocks/${encodeURIComponent(blockId)}/verify`, {}), () => store.verifyBlock(blockId));
  out.setFacadeImage = (blockId: string, dataUrl: string | null) => {
    if (dataUrl && dataUrl.length > 3_000_000) return Promise.resolve(fail("Файл больше 3 МБ. Попробуйте другой рендер."));
    return write(`setFacadeImage:${blockId}`, ["structure"], () => apiPost(`/projects/blocks/${encodeURIComponent(blockId)}/facade`, { dataUrl }), () => store.setFacadeImage(blockId, dataUrl));
  };
  out.setFacadeFit = (blockId: string, fit: { top: number; bottom: number }) =>
    write(
      `setFacadeFit:${blockId}`,
      ["structure"],
      () => apiPost(`/projects/blocks/${encodeURIComponent(blockId)}/facade-fit`, fit),
      () => store.setFacadeFit(blockId, fit),
    );
  out.importUnits = async (input: Parameters<DemoStore["importUnits"]>[0]): Promise<ImportResult> => {
    if (!canRoute(["structure"])) return store.importUnits(input);
    try {
      const result = await apiPost<{ added: number; skipped: number }>("/units/import", input);
      await hydrate(true);
      return { ok: true, added: Number(result.added ?? 0), skipped: Number(result.skipped ?? 0) };
    } catch (error) {
      if (isSessionError(error)) markSession(false);
      return { ok: false, reason: reasonOf(error) };
    }
  };

  out.createContract = async (input: Parameters<DemoStore["createContract"]>[0]): Promise<ContractResult> => {
    if (!canRoute(CONTRACT_DOMAINS)) return store.createContract(input);
    const unit = current("units").find((row) => row.id === input.unitId);
    const client = current("clients").find((row) => row.id === input.clientId);
    if (!unit) return { ok: false, reason: "Помещение не найдено" };
    if (!client) return { ok: false, reason: "Клиент не найден" };
    try {
      const created = await apiPost<{ id: string }>("/contracts", input);
      await hydrate(true);
      return { ok: true, id: text(created.id) };
    } catch (error) {
      if (isSessionError(error)) markSession(false);
      return { ok: false, reason: reasonOf(error) };
    }
  };

  out.postPayment = (input: Parameters<DemoStore["postPayment"]>[0]) =>
    write("postPayment", CONTRACT_DOMAINS, () => apiPost("/payments", input), () => store.postPayment(input));
  out.liquidatePayment = (id: string, reason: string) =>
    write(`liquidatePayment:${id}`, [...CONTRACT_DOMAINS, "audit"], () => apiPost(`/payments/${encodeURIComponent(id)}/liquidate`, { reason }), () => store.liquidatePayment(id, reason));
  out.terminateContract = (id: string, reason: string) =>
    write(`terminateContract:${id}`, ["contracts", "structure"], () => apiPost(`/contracts/${encodeURIComponent(id)}/terminate`, { reason }), () => store.terminateContract(id, reason));

  out.postCash = (input: Parameters<DemoStore["postCash"]>[0]) => write("postCash", CASH_DOMAINS, () => apiPost("/cash", input), () => store.postCash(input));
  out.liquidateCash = (id: string, reason: string) =>
    write(`liquidateCash:${id}`, ["cash", "housing", "audit", "notifications"], () => apiPost(`/cash/${encodeURIComponent(id)}/liquidate`, { reason }), () => store.liquidateCash(id, reason));
  out.addExchangeRate = (buyUsdToTjs: number, sellTjsToUsd?: number) =>
    write(
      `addExchangeRate:${buyUsdToTjs}:${sellTjsToUsd ?? ""}`,
      ["cash", "audit"],
      () => apiPost("/cash/rates", { buyUsdToTjs, ...(sellTjsToUsd !== undefined ? { sellTjsToUsd } : {}) }),
      () => store.addExchangeRate(buyUsdToTjs, sellTjsToUsd),
    );
  out.addAccount = (input: Parameters<DemoStore["addAccount"]>[0]) => write("addAccount", ["cash"], () => apiPost("/cash/accounts", input), () => store.addAccount(input));
  out.addCategory = (input: Parameters<DemoStore["addCategory"]>[0]) => write("addCategory", ["cash"], () => apiPost("/cash/categories", input), () => store.addCategory(input));

  out.payPayroll = (rowId: string) => write(`payPayroll:${rowId}`, ["payroll", "cash"], () => apiPost(`/payroll/${encodeURIComponent(rowId)}/pay`, {}), () => store.payPayroll(rowId));

  out.addRequisition = (input: Parameters<DemoStore["addRequisition"]>[0]) => write("addRequisition", ["warehouse"], () => apiPost("/warehouse/requisitions", input), () => store.addRequisition(input));
  out.updateRequisition = (id: string, input: Parameters<DemoStore["updateRequisition"]>[1]) =>
    write(`updateRequisition:${id}`, ["warehouse"], () => apiPatch(`/warehouse/requisitions/${encodeURIComponent(id)}`, input), () => store.updateRequisition(id, input));
  out.deleteRequisition = (id: string) =>
    write(`deleteRequisition:${id}`, ["warehouse"], () => apiDelete(`/warehouse/requisitions/${encodeURIComponent(id)}`), () => store.deleteRequisition(id));
  out.issueRequisition = (id: string) =>
    write(`issueRequisition:${id}`, ["warehouse"], () => apiPost(`/warehouse/requisitions/${encodeURIComponent(id)}/issue`, {}), () => store.issueRequisition(id));
  out.cancelRequisition = (id: string) =>
    write(`cancelRequisition:${id}`, ["warehouse"], () => apiPost(`/warehouse/requisitions/${encodeURIComponent(id)}/cancel`, {}), () => store.cancelRequisition(id));
  out.addStock = (input: Parameters<DemoStore["addStock"]>[0]) => write("addStock", ["warehouse"], () => apiPost("/warehouse/stocks", input), () => store.addStock(input));
  out.updateStock = (id: string, input: Parameters<DemoStore["updateStock"]>[1]) =>
    write(`updateStock:${id}`, ["warehouse"], () => apiPatch(`/warehouse/stocks/${encodeURIComponent(id)}`, input), () => store.updateStock(id, input));
  out.deleteStock = (id: string) =>
    write(`deleteStock:${id}`, ["warehouse"], () => apiDelete(`/warehouse/stocks/${encodeURIComponent(id)}`), () => store.deleteStock(id));
  out.postInvoice = (input: Parameters<DemoStore["postInvoice"]>[0]) => write("postInvoice", ["warehouse", "cash"], () => apiPost("/invoices", input), () => store.postInvoice(input));
  out.updateInvoice = (id: string, input: Parameters<DemoStore["updateInvoice"]>[1]) =>
    write(`updateInvoice:${id}`, ["warehouse"], () => apiPatch(`/invoices/${encodeURIComponent(id)}`, input), () => store.updateInvoice(id, input));
  out.liquidateInvoice = (id: string, reason: string) =>
    write(`liquidateInvoice:${id}`, ["warehouse", "cash", "audit", "notifications"], () => apiPost(`/invoices/${encodeURIComponent(id)}/liquidate`, { reason }), () => store.liquidateInvoice(id, reason));

  out.accrueHousing = (period: string, tariff: number) => write(`accrueHousing:${period}`, ["housing"], () => apiPost("/housing/accrue", { period, tariff }), () => store.accrueHousing(period, tariff));
  out.payHousing = (chargeId: string, amount: number, accountId?: string) =>
    write(
      `payHousing:${chargeId}`,
      ["housing", "cash"],
      () => apiPost(`/housing/charges/${encodeURIComponent(chargeId)}/pay`, { amount, accountId }),
      () => store.payHousing(chargeId, amount, accountId),
    );
  out.addHousingRequest = (input: Parameters<DemoStore["addHousingRequest"]>[0]) => write("addHousingRequest", ["housing"], () => apiPost("/housing/requests", input), () => store.addHousingRequest(input));
  out.closeHousingRequest = (id: string) =>
    write(`closeHousingRequest:${id}`, ["housing"], () => apiPost(`/housing/requests/${encodeURIComponent(id)}/close`, {}), () => store.closeHousingRequest(id));

  out.addAsset = (input: Parameters<DemoStore["addAsset"]>[0]) => write("addAsset", ["assets"], () => apiPost("/assets", input), () => store.addAsset(input));
  out.addCounterparty = (input: Parameters<DemoStore["addCounterparty"]>[0]) => write("addCounterparty", ["counterparties"], () => apiPost("/counterparties", input), () => store.addCounterparty(input));
  out.updateCounterparty = (id: string, input: Parameters<DemoStore["updateCounterparty"]>[1]) =>
    write(`updateCounterparty:${id}`, ["counterparties"], () => apiPatch(`/counterparties/${encodeURIComponent(id)}`, input), () => store.updateCounterparty(id, input));
  out.deleteCounterparty = (id: string) =>
    write(`deleteCounterparty:${id}`, ["counterparties"], () => apiDelete(`/counterparties/${encodeURIComponent(id)}`), () => store.deleteCounterparty(id));
  out.addEmployee = (input: Parameters<DemoStore["addEmployee"]>[0]) => write("addEmployee", ["people"], () => apiPost("/employees", input), () => store.addEmployee(input));
  out.addUser = (input: Parameters<DemoStore["addUser"]>[0]) => write("addUser", ["people"], () => apiPost("/users", input), () => store.addUser(input));

  out.updateConstruction = (id: string, progressPct: number) =>
    write(`updateConstruction:${id}`, ["construction", "structure"], () => apiPost(`/construction/${encodeURIComponent(id)}/progress`, { progressPct }), () => store.updateConstruction(id, progressPct));
  out.addWork = (input: Parameters<DemoStore["addWork"]>[0]) =>
    write("addWork", ["construction", "structure"], () => apiPost("/construction", input), () => store.addWork(input));
  out.updateWork = (id: string, input: Parameters<DemoStore["updateWork"]>[1]) =>
    write(`updateWork:${id}`, ["construction", "structure"], () => apiPatch(`/construction/${encodeURIComponent(id)}`, input), () => store.updateWork(id, input));
  out.deleteWork = (id: string) =>
    write(`deleteWork:${id}`, ["construction", "structure"], () => apiDelete(`/construction/${encodeURIComponent(id)}`), () => store.deleteWork(id));
  out.moveWork = (id: string, deltaDays: number) =>
    write(`moveWork:${id}:${deltaDays}`, ["construction", "structure"], () => apiPost(`/construction/${encodeURIComponent(id)}/move`, { deltaDays }), () => store.moveWork(id, deltaDays));
  out.setBlockForeman = (blockId: string, employeeId: string | null) =>
    write(`setBlockForeman:${blockId}:${employeeId ?? ""}`, ["structure"], () => apiPost(`/projects/blocks/${encodeURIComponent(blockId)}/foreman`, { employeeId }), () => store.setBlockForeman(blockId, employeeId));
  out.addTypicalSchedule = (blockId: string) =>
    write(`addTypicalSchedule:${blockId}`, ["construction", "structure"], () => apiPost(`/construction/blocks/${encodeURIComponent(blockId)}/typical`, {}), () => store.addTypicalSchedule(blockId));

  out.toggleModule = (key: string, enabled: boolean) =>
    write(`toggleModule:${key}`, ["settings"], () => apiPost(`/settings/modules/${encodeURIComponent(key)}`, { enabled }), () => store.toggleModule(key, enabled));
  out.toggleRule = (id: string, active: boolean) =>
    write(`toggleRule:${id}`, ["settings"], () => apiPost(`/settings/rules/${encodeURIComponent(id)}`, { active }), () => store.toggleRule(id, active));
  out.setRuleThreshold = (id: string, thresholdUsd: number) =>
    write(`setRuleThreshold:${id}`, ["settings"], () => apiPost(`/settings/rules/${encodeURIComponent(id)}`, { thresholdUsd }), () => store.setRuleThreshold(id, thresholdUsd));
  out.addSmsTemplate = (input: Parameters<DemoStore["addSmsTemplate"]>[0]) => write("addSmsTemplate", ["settings"], () => apiPost("/settings/sms-templates", input), () => store.addSmsTemplate(input));

  out.login = async (email: string, password: string): Promise<ActionResult> => {
    if (await apiHealthy()) {
      try {
        const session = await apiLogin(email, password);
        store.signIn({ id: session.user.id, email: session.user.email, role: session.user.role as Parameters<DemoStore["signIn"]>[0]["role"], name: session.user.name });
        await hydrate(true);
        return ok;
      } catch (error) {
        markSession(false);
        return fail(reasonOf(error));
      }
    }
    // No API on this machine: the built-in demo state stays the data source, and it is labelled as such.
    return store.login(email, password);
  };

  out.changePassword = async (current: string, next: string): Promise<ActionResult> => {
    if (!hasSession()) return store.changePassword(current, next);
    try {
      await apiChangePassword(current, next);
      return ok;
    } catch (error) {
      return fail(reasonOf(error));
    }
  };

  out.logout = () => {
    const finish = () => {
      slice = null;
      apiDomains = new Set();
      missingDomains = [];
      failedDomains = [];
      permissions = null;
      markSession(false);
      bump();
      store.logout();
      if (typeof window !== "undefined") window.dispatchEvent(new Event("samad:session-ended"));
    };
    if (hasSession()) void apiLogout().finally(finish);
    else finish();
  };

  out.reset = () => {
    // The database is not reset by this button: it only clears the local demo state and the loaded slice.
    store.reset();
    slice = null;
    apiDomains = new Set();
    missingDomains = [];
    bump();
  };

  return out as unknown as DemoStore;
}

export const syncedStore: DemoStore = wrap(demoStore);

/** Live-only: one call writes the contact note and its next step, then refreshes the lead slice. */
export function addLeadContactNote(
  leadId: string,
  input: { text: string; nextFollowupAt?: string | null; waiting?: boolean },
): Promise<ActionResult> {
  return write(
    `addLeadNote:${leadId}`,
    ["leads"],
    () => apiPost(`/leads/${encodeURIComponent(leadId)}/notes`, input),
    () => fail("История контактов доступна только в CRM"),
  );
}

// The session cookie survives reloads but the in-memory slice does not. The CRM restores its own
// session before mounting screens, so only the demo area probes the cookie here.
if (typeof window !== "undefined" && !window.location.pathname.startsWith("/crm")) {
  const restore = async () => {
    try {
      const profile = await apiMe();
      demoStore.signIn({
        id: profile.id,
        email: profile.email,
        role: profile.role as Parameters<DemoStore["signIn"]>[0]["role"],
        name: profile.name,
      });
      await hydrate(true, profile);
    } catch {
      markSession(false);
    }
  };
  if (document.readyState === "complete") setTimeout(restore, 0);
  else window.addEventListener("load", restore, { once: true });
}
