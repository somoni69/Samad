"use client";

// Read slices come from the API per domain; a domain that could not be loaded stays empty.
// Writes go to the API whenever every domain they touch is API-backed. A refused write is reported with the
// server's reason and is NOT applied locally, so the screen never shows a change the database does not have.
import {
  type ActionResult,
  type ContractResult,
  type AppState,
  type AppStore,
  type ImportResult,
} from "@wedom/shared";
import {
  API_URL,
  ApiError,
  apiChangePassword,
  apiDelete,
  apiGet,
  apiHealthy,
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
import { emptyState } from "@/lib/live-state";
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

/** Shown in the top bar when a section could not be loaded from the database. */
const DOMAIN_LABEL: Record<DomainKey, string> = {
  clients: "клиенты", leads: "лиды", notifications: "уведомления", cash: "касса", payments: "платежи",
  structure: "структура ЖК", contracts: "договоры", warehouse: "склад", housing: "квартплата", payroll: "ведомость",
  settings: "настройки", people: "сотрудники", construction: "стройка", assets: "имущество",
  counterparties: "контрагенты", tasks: "задачи", audit: "аудит",
};

const ok: ActionResult = { ok: true };
const fail = (reason: string): ActionResult => ({ ok: false, reason });
const UNAVAILABLE = "Раздел сейчас недоступен. Обновите страницу и повторите.";

// Raw API rows -> AppState shapes (extra DB fields such as tenantId are dropped, money is already numeric).
type Row = Record<string, unknown>;
type Of<K extends keyof AppState> = AppState[K] extends (infer T)[] ? T : never;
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

// Facades are stored as files by the API and referenced by a relative URL; data URLs pass through.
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
    reservedClientId: textOrNull(r.reservedClientId), reservedUntil: textOrNull(r.reservedUntil),
  };
}

function adaptContract(r: Row): Of<"contracts"> {
  return {
    id: text(r.id), number: text(r.number), unitId: text(r.unitId), clientId: text(r.clientId), managerId: text(r.managerId),
    signedDate: text(r.signedDate), currency: r.currency as Of<"contracts">["currency"], exchangeRate: num(r.exchangeRate),
    totalAmount: num(r.totalAmount), downPayment: num(r.downPayment), status: r.status as Of<"contracts">["status"],
    reissuedFromId: textOrNull(r.reissuedFromId), reissuedToId: textOrNull(r.reissuedToId),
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
  load: () => Promise<Partial<AppState>>;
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
      return {
        accounts: cash.accounts.map((a) => ({
          id: text(a.id), name: text(a.name), type: a.type as Of<"accounts">["type"], currency: a.currency as Of<"accounts">["currency"],
          balance: num(a.balance), cashierIds: [],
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

/** Older notification rows still point at /app; they must open the same section in /crm. */
function withCrmNotificationHrefs(rows: AppState["notifications"]): AppState["notifications"] {
  return rows.map((item) => (item.href.startsWith("/app") ? { ...item, href: `/crm${item.href.slice("/app".length)}` } : item));
}

let slice: Partial<AppState> | null = null;
let apiDomains = new Set<DomainKey>();
/** Domains that failed to load for a reason other than rights: the screen is showing less than the company has. */
let failedDomains: DomainKey[] = [];
let permissions: PermissionMap | null = null;
let version = 0;
const listeners = new Set<() => void>();

/** The signed-in company with empty collections; every row on screen comes from the API slice on top of it. */
let liveBase: AppState | null = null;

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

export function activeSlice(): Partial<AppState> | null {
  return slice;
}

export function setLiveBase(base: AppState | null): void {
  liveBase = base;
  bump();
}

export function liveBaseState(): AppState | null {
  return liveBase;
}

/**
 * Sections whose data did not arrive for a reason other than rights. In the CRM an empty list then means
 * "could not load", not "the company has nothing" — the difference the user must not guess.
 */
export function unloadedDomains(): string[] {
  return failedDomains.map((domain) => DOMAIN_LABEL[domain]);
}

/** Rights the server resolved for this session; null until they arrive, when the local matrix decides. */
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

/** Loads every domain this session may read; a domain that refuses or fails stays empty. */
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
  const next: Partial<AppState> = {};
  const loaded = new Set<DomainKey>();
  const failed: DomainKey[] = [];
  for (const result of results) {
    if (!result.part) {
      if (!result.refused) failed.push(result.domain);
      continue;
    }
    Object.assign(next, result.part);
    loaded.add(result.domain);
  }
  if (next.notifications) next.notifications = withCrmNotificationHrefs(next.notifications);
  slice = loaded.size > 0 ? next : null;
  apiDomains = loaded;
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
  const updates: Partial<AppState> = {};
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

/** Re-reads one or more domains after a write whose result touches more than its own domain. */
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
 * One write, always to the API. An unreachable section refuses the write and says so.
 * A server refusal is returned as-is and nothing is changed locally.
 */
function write(
  key: string,
  domains: DomainKey[],
  api: () => Promise<unknown>,
): Promise<ActionResult> {
  if (!canRoute(domains)) return Promise.resolve(fail(UNAVAILABLE));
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

function createApiStore(): AppStore {
  const out: Record<string, unknown> = {};
  const baseState = (): AppState => liveBase ?? emptyState();
  const current = <K extends keyof AppState>(key: K): AppState[K] => (slice?.[key] ?? baseState()[key]) as AppState[K];

  // Screens that read a just-written row back see the database copy.
  out.getState = () => (slice ? ({ ...baseState(), ...slice } as AppState) : baseState());

  out.markNotificationRead = (id: string) =>
    write(`markNotificationRead:${id}`, ["notifications"], () => apiPost(`/notifications/${encodeURIComponent(id)}/read`, {}));
  out.markAllRead = () => write("markAllRead", ["notifications"], () => apiPost("/notifications/read-all", {}));
  out.clearReadNotifications = () =>
    write("clearReadNotifications", ["notifications"], () => apiPost("/notifications/clear-read", {}));

  out.toggleTask = (id: string) =>
    write(`toggleTask:${id}`, ["tasks"], () => apiPost(`/tasks/${encodeURIComponent(id)}/toggle`, {}));
  out.moveTask = (id: string, bucket: Parameters<AppStore["moveTask"]>[1]) =>
    write(`moveTask:${id}:${bucket}`, ["tasks"], () => apiPost(`/tasks/${encodeURIComponent(id)}/bucket`, { bucket }));
  out.addTask = (input: Parameters<AppStore["addTask"]>[0]) => write("addTask", ["tasks"], () => apiPost("/tasks", input));
  out.assignTask = (id: string, assigneeId: string) =>
    write(`assignTask:${id}:${assigneeId}`, ["tasks"], () => apiPost(`/tasks/${encodeURIComponent(id)}/assignee`, { assigneeId }));
  out.editTask = (id: string, input: Parameters<AppStore["editTask"]>[1]) =>
    write(`editTask:${id}`, ["tasks"], () => apiPatch(`/tasks/${encodeURIComponent(id)}`, input));
  out.removeTask = (id: string) =>
    write(`removeTask:${id}`, ["tasks"], () => apiDelete(`/tasks/${encodeURIComponent(id)}`));

  out.addLead = (input: Parameters<AppStore["addLead"]>[0]) => write("addLead", ["leads"], () => apiPost("/leads", input));
  out.updateLead = (id: string, input: Parameters<AppStore["updateLead"]>[1]) =>
    write(`updateLead:${id}`, ["leads"], () => apiPatch(`/leads/${encodeURIComponent(id)}`, input));
  out.deleteLead = (id: string) => write(`deleteLead:${id}`, ["leads"], () => apiDelete(`/leads/${encodeURIComponent(id)}`));
  out.moveLead = (id: string, stage: string) =>
    write(`moveLead:${id}:${stage}`, ["leads"], () => apiPost(`/leads/${encodeURIComponent(id)}/stage`, { stage }));

  out.addClient = (input: Parameters<AppStore["addClient"]>[0]) => {
    const clash = current("clients").some((client) => client.phone === input.phone)
      || (input.passportSeries !== "" && current("clients").some((client) => client.passportSeries === input.passportSeries));
    if (clash) return Promise.resolve(fail("Клиент с таким телефоном или паспортом уже есть"));
    return write("addClient", ["clients"], () => apiPost("/clients", input));
  };
  out.updateClient = (id: string, input: Parameters<AppStore["updateClient"]>[1]) => {
    const clash = current("clients").some(
      (client) => client.id !== id && (client.phone === input.phone || (input.passportSeries !== "" && client.passportSeries === input.passportSeries)),
    );
    if (clash) return Promise.resolve(fail("Клиент с таким телефоном или паспортом уже есть"));
    return write(`updateClient:${id}`, ["clients"], () => apiPatch(`/clients/${encodeURIComponent(id)}`, input));
  };
  out.deleteClient = (id: string) => write(`deleteClient:${id}`, ["clients"], () => apiDelete(`/clients/${encodeURIComponent(id)}`));
  out.closePortalSession = (clientId: string) =>
    write(`closePortalSession:${clientId}`, ["clients"], () => apiPost(`/portal/sessions/${encodeURIComponent(clientId)}/close`, {}));
  out.issuePortalAccess = async (clientId: string) => {
    if (!canRoute(["clients"])) {
      return { ok: false as const, reason: UNAVAILABLE };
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

  out.bookUnit = (unitId: string, input: { clientId: string; until: string }) =>
    write(`bookUnit:${unitId}`, ["structure"], () => apiPost(`/units/${encodeURIComponent(unitId)}/book`, input));
  out.releaseUnit = (unitId: string) =>
    write(`releaseUnit:${unitId}`, ["structure"], () => apiPost(`/units/${encodeURIComponent(unitId)}/release`, {}));
  out.addProject = (input: Parameters<AppStore["addProject"]>[0]) => write("addProject", ["structure"], () => apiPost("/projects", input));
  out.addBlock = (input: Parameters<AppStore["addBlock"]>[0]) =>
    write("addBlock", ["structure"], () => apiPost(`/projects/${encodeURIComponent(input.projectId)}/blocks`, { name: input.name, floors: input.floors, entrances: input.entrances }));
  out.addUnit = (input: Parameters<AppStore["addUnit"]>[0]) => write("addUnit", ["structure"], () => apiPost("/units", input));
  out.setPlannedBudget = (blockId: string, plannedBudgetTjs: number) =>
    write(`setPlannedBudget:${blockId}`, ["structure"], () => apiPost(`/projects/blocks/${encodeURIComponent(blockId)}/planned-budget`, { plannedBudgetTjs }));
  out.setShowProgress = (blockId: string, value: boolean) =>
    write(`setShowProgress:${blockId}`, ["structure"], () => apiPost(`/projects/blocks/${encodeURIComponent(blockId)}/show-progress`, { value }));
  out.verifyBlock = (blockId: string) =>
    write(`verifyBlock:${blockId}`, ["structure", "notifications"], () => apiPost(`/projects/blocks/${encodeURIComponent(blockId)}/verify`, {}));
  out.setFacadeImage = (blockId: string, dataUrl: string | null) => {
    if (dataUrl && dataUrl.length > 3_000_000) return Promise.resolve(fail("Файл больше 3 МБ. Попробуйте другой рендер."));
    return write(`setFacadeImage:${blockId}`, ["structure"], () => apiPost(`/projects/blocks/${encodeURIComponent(blockId)}/facade`, { dataUrl }));
  };
  out.setFacadeFit = (blockId: string, fit: { top: number; bottom: number }) =>
    write(
      `setFacadeFit:${blockId}`,
      ["structure"],
      () => apiPost(`/projects/blocks/${encodeURIComponent(blockId)}/facade-fit`, fit),
    );
  out.importUnits = async (input: Parameters<AppStore["importUnits"]>[0]): Promise<ImportResult> => {
    if (!canRoute(["structure"])) return { ok: false, reason: UNAVAILABLE };
    try {
      const result = await apiPost<{ added: number; skipped: number }>("/units/import", input);
      await hydrate(true);
      return { ok: true, added: Number(result.added ?? 0), skipped: Number(result.skipped ?? 0) };
    } catch (error) {
      if (isSessionError(error)) markSession(false);
      return { ok: false, reason: reasonOf(error) };
    }
  };

  out.createContract = async (input: Parameters<AppStore["createContract"]>[0]): Promise<ContractResult> => {
    if (!canRoute(CONTRACT_DOMAINS)) return { ok: false, reason: UNAVAILABLE };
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

  out.reissueContract = async (id: string, input: Parameters<AppStore["reissueContract"]>[1]): Promise<ContractResult> => {
    if (!canRoute(CONTRACT_DOMAINS)) return { ok: false, reason: UNAVAILABLE };
    try {
      const created = await apiPost<{ id: string }>(`/contracts/${encodeURIComponent(id)}/reissue`, input);
      await hydrate(true);
      return { ok: true, id: text(created.id) };
    } catch (error) {
      if (isSessionError(error)) markSession(false);
      return { ok: false, reason: reasonOf(error) };
    }
  };

  out.postPayment = (input: Parameters<AppStore["postPayment"]>[0]) =>
    write("postPayment", CONTRACT_DOMAINS, () => apiPost("/payments", input));
  out.liquidatePayment = (id: string, reason: string) =>
    write(`liquidatePayment:${id}`, [...CONTRACT_DOMAINS, "audit"], () => apiPost(`/payments/${encodeURIComponent(id)}/liquidate`, { reason }));
  out.terminateContract = (id: string, reason: string) =>
    write(`terminateContract:${id}`, ["contracts", "structure"], () => apiPost(`/contracts/${encodeURIComponent(id)}/terminate`, { reason }));

  out.postCash = (input: Parameters<AppStore["postCash"]>[0]) => write("postCash", CASH_DOMAINS, () => apiPost("/cash", input));
  out.liquidateCash = (id: string, reason: string) =>
    write(`liquidateCash:${id}`, ["cash", "housing", "audit", "notifications"], () => apiPost(`/cash/${encodeURIComponent(id)}/liquidate`, { reason }));
  out.addExchangeRate = (buyUsdToTjs: number, sellUsdToTjs?: number) =>
    write(
      `addExchangeRate:${buyUsdToTjs}:${sellUsdToTjs ?? ""}`,
      ["cash", "audit"],
      () => apiPost("/cash/rates", { buyUsdToTjs, ...(sellUsdToTjs !== undefined ? { sellUsdToTjs } : {}) }),
    );
  out.addAccount = (input: Parameters<AppStore["addAccount"]>[0]) => write("addAccount", ["cash"], () => apiPost("/cash/accounts", input));
  out.addCategory = (input: Parameters<AppStore["addCategory"]>[0]) => write("addCategory", ["cash"], () => apiPost("/cash/categories", input));

  out.payPayroll = (rowId: string) => write(`payPayroll:${rowId}`, ["payroll", "cash"], () => apiPost(`/payroll/${encodeURIComponent(rowId)}/pay`, {}));

  out.addRequisition = (input: Parameters<AppStore["addRequisition"]>[0]) => write("addRequisition", ["warehouse"], () => apiPost("/warehouse/requisitions", input));
  out.updateRequisition = (id: string, input: Parameters<AppStore["updateRequisition"]>[1]) =>
    write(`updateRequisition:${id}`, ["warehouse"], () => apiPatch(`/warehouse/requisitions/${encodeURIComponent(id)}`, input));
  out.deleteRequisition = (id: string) =>
    write(`deleteRequisition:${id}`, ["warehouse"], () => apiDelete(`/warehouse/requisitions/${encodeURIComponent(id)}`));
  out.issueRequisition = (id: string) =>
    write(`issueRequisition:${id}`, ["warehouse"], () => apiPost(`/warehouse/requisitions/${encodeURIComponent(id)}/issue`, {}));
  out.cancelRequisition = (id: string) =>
    write(`cancelRequisition:${id}`, ["warehouse"], () => apiPost(`/warehouse/requisitions/${encodeURIComponent(id)}/cancel`, {}));
  out.addStock = (input: Parameters<AppStore["addStock"]>[0]) => write("addStock", ["warehouse"], () => apiPost("/warehouse/stocks", input));
  out.updateStock = (id: string, input: Parameters<AppStore["updateStock"]>[1]) =>
    write(`updateStock:${id}`, ["warehouse"], () => apiPatch(`/warehouse/stocks/${encodeURIComponent(id)}`, input));
  out.deleteStock = (id: string) =>
    write(`deleteStock:${id}`, ["warehouse"], () => apiDelete(`/warehouse/stocks/${encodeURIComponent(id)}`));
  out.postInvoice = (input: Parameters<AppStore["postInvoice"]>[0]) => write("postInvoice", ["warehouse", "cash"], () => apiPost("/invoices", input));
  out.updateInvoice = (id: string, input: Parameters<AppStore["updateInvoice"]>[1]) =>
    write(`updateInvoice:${id}`, ["warehouse"], () => apiPatch(`/invoices/${encodeURIComponent(id)}`, input));
  out.liquidateInvoice = (id: string, reason: string) =>
    write(`liquidateInvoice:${id}`, ["warehouse", "cash", "audit", "notifications"], () => apiPost(`/invoices/${encodeURIComponent(id)}/liquidate`, { reason }));

  out.accrueHousing = (period: string, tariff: number) => write(`accrueHousing:${period}`, ["housing"], () => apiPost("/housing/accrue", { period, tariff }));
  out.payHousing = (chargeId: string, amount: number, accountId?: string) =>
    write(
      `payHousing:${chargeId}`,
      ["housing", "cash"],
      () => apiPost(`/housing/charges/${encodeURIComponent(chargeId)}/pay`, { amount, accountId }),
    );
  out.addHousingRequest = (input: Parameters<AppStore["addHousingRequest"]>[0]) => write("addHousingRequest", ["housing"], () => apiPost("/housing/requests", input));
  out.closeHousingRequest = (id: string) =>
    write(`closeHousingRequest:${id}`, ["housing"], () => apiPost(`/housing/requests/${encodeURIComponent(id)}/close`, {}));

  out.addAsset = (input: Parameters<AppStore["addAsset"]>[0]) => write("addAsset", ["assets"], () => apiPost("/assets", input));
  out.addCounterparty = (input: Parameters<AppStore["addCounterparty"]>[0]) => write("addCounterparty", ["counterparties"], () => apiPost("/counterparties", input));
  out.updateCounterparty = (id: string, input: Parameters<AppStore["updateCounterparty"]>[1]) =>
    write(`updateCounterparty:${id}`, ["counterparties"], () => apiPatch(`/counterparties/${encodeURIComponent(id)}`, input));
  out.deleteCounterparty = (id: string) =>
    write(`deleteCounterparty:${id}`, ["counterparties"], () => apiDelete(`/counterparties/${encodeURIComponent(id)}`));
  out.addEmployee = (input: Parameters<AppStore["addEmployee"]>[0]) => write("addEmployee", ["people"], () => apiPost("/employees", input));
  out.addUser = (input: Parameters<AppStore["addUser"]>[0]) => write("addUser", ["people"], () => apiPost("/users", input));
  out.changePassword = async (current: string, next: string): Promise<ActionResult> => {
    if (!hasSession()) return fail("Сессия закончилась. Войдите снова.");
    try {
      await apiChangePassword(current, next);
      return ok;
    } catch (error) {
      return fail(reasonOf(error));
    }
  };

  out.updateConstruction = (id: string, progressPct: number) =>
    write(`updateConstruction:${id}`, ["construction", "structure"], () => apiPost(`/construction/${encodeURIComponent(id)}/progress`, { progressPct }));
  out.addWork = (input: Parameters<AppStore["addWork"]>[0]) =>
    write("addWork", ["construction", "structure"], () => apiPost("/construction", input));
  out.updateWork = (id: string, input: Parameters<AppStore["updateWork"]>[1]) =>
    write(`updateWork:${id}`, ["construction", "structure"], () => apiPatch(`/construction/${encodeURIComponent(id)}`, input));
  out.deleteWork = (id: string) =>
    write(`deleteWork:${id}`, ["construction", "structure"], () => apiDelete(`/construction/${encodeURIComponent(id)}`));
  out.moveWork = (id: string, deltaDays: number) =>
    write(`moveWork:${id}:${deltaDays}`, ["construction", "structure"], () => apiPost(`/construction/${encodeURIComponent(id)}/move`, { deltaDays }));
  out.setBlockForeman = (blockId: string, employeeId: string | null) =>
    write(`setBlockForeman:${blockId}:${employeeId ?? ""}`, ["structure"], () => apiPost(`/projects/blocks/${encodeURIComponent(blockId)}/foreman`, { employeeId }));
  out.addTypicalSchedule = (blockId: string) =>
    write(`addTypicalSchedule:${blockId}`, ["construction", "structure"], () => apiPost(`/construction/blocks/${encodeURIComponent(blockId)}/typical`, {}));

  out.toggleModule = (key: string, enabled: boolean) =>
    write(`toggleModule:${key}`, ["settings"], () => apiPost(`/settings/modules/${encodeURIComponent(key)}`, { enabled }));
  out.toggleRule = (id: string, active: boolean) =>
    write(`toggleRule:${id}`, ["settings"], () => apiPost(`/settings/rules/${encodeURIComponent(id)}`, { active }));
  out.setRuleThreshold = (id: string, thresholdUsd: number) =>
    write(`setRuleThreshold:${id}`, ["settings"], () => apiPost(`/settings/rules/${encodeURIComponent(id)}`, { thresholdUsd }));
  out.addSmsTemplate = (input: Parameters<AppStore["addSmsTemplate"]>[0]) => write("addSmsTemplate", ["settings"], () => apiPost("/settings/sms-templates", input));


  out.logout = () => {
    const finish = () => {
      slice = null;
      apiDomains = new Set();
      failedDomains = [];
      permissions = null;
      markSession(false);
      bump();
      if (typeof window !== "undefined") window.dispatchEvent(new Event("samad:session-ended"));
    };
    if (hasSession()) void apiLogout().finally(finish);
    else finish();
  };

  // A write this file does not route to the API is refused, never applied in the browser.
  return new Proxy(out, {
    get(target, property) {
      if (property in target) return target[property as string];
      return () => Promise.resolve(fail(UNAVAILABLE));
    },
  }) as unknown as AppStore;
}

export const syncedStore: AppStore = createApiStore();

/** Live-only: one call writes the contact note and its next step, then refreshes the lead slice. */
export function addLeadContactNote(
  leadId: string,
  input: { text: string; nextFollowupAt?: string | null; waiting?: boolean },
): Promise<ActionResult> {
  return write(
    `addLeadNote:${leadId}`,
    ["leads"],
    () => apiPost(`/leads/${encodeURIComponent(leadId)}/notes`, input),
  );
}

