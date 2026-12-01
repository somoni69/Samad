import { bucketDueDate, daysBetween, monthKey, periodLabel, shiftDays } from "../dates";
import { add2, equivalents, formatMoney, formatQty, mul2, phoneDigits, round2, round3, round4, sellOf, sellQuoteOf, sub2 } from "../money";
import { exchangeLegs, rateNote, rateSpreadProblem } from "../fx";
import { payrollOrderLink, payrollRowOfOrder } from "../payroll";
import { housingBillable, housingChargeOfOrder, housingOrderLink, housingPayProblem, housingPeriodProblem, housingTariffProblem } from "../housing";
import { buildEqualSchedule } from "../schedule";
import type { ConstructionTask, Currency, DemoState, LeadStage, PaymentType, Role, RuleEvent } from "../types";
import { findStockRow, materialKey, quantityByMaterial, sameUnit, stockChangeNote, transferDestination, transferProblem, unitMismatch } from "../warehouse";
import { createInitialState, quotesOnAt, rateOn, rateOnAt, reallocate } from "./generate";

/** Password every seeded demo user signs in with; a real deployment replaces it per user. */
export const DEMO_PASSWORD = "samad-demo";

export const MIN_PASSWORD = 8;

/** Salary is paid from the TJS bank account, as in the seeded chart of accounts. */
const PAYROLL_ACCOUNT_ID = "acc-bank-tjs";

/** Result of a write: applied, or refused with a reason the UI must show instead of pretending it worked. */
export type ActionResult = { ok: true } | { ok: false; reason: string };
export type PortalAccessResult = { ok: true; code: string | null } | { ok: false; reason: string };
export type ContractResult = { ok: true; id: string } | { ok: false; reason: string };
export type ImportResult = { ok: true; added: number; skipped: number } | { ok: false; reason: string };

const ok: ActionResult = { ok: true };
const fail = (reason: string): ActionResult => ({ ok: false, reason });

/** «ЖК Образец · Блок А, кв. 12»: how a unit is named in the purpose of a cash order, as the API names it. */
function unitPlace(state: DemoState, unitId: string): string {
  const unit = state.units.find((item) => item.id === unitId);
  if (!unit) return "Помещение";
  const place = [state.projects.find((item) => item.id === unit.projectId)?.name, state.blocks.find((item) => item.id === unit.blockId)?.name]
    .filter(Boolean)
    .join(" · ");
  return `${place}${place ? ", " : ""}кв. ${unit.unitNumber}`;
}

type RequestInput = { type: DemoState["requisitions"][number]["type"]; fromProjectId: string; toLabel: string; material: string; unit: string; quantity: number };

/**
 * The checks of the API's checkRequest (apps/api/src/warehouse/warehouse.service.ts): a write-off or a move names a
 * material on that ЖК's warehouse in its unit, a move goes to another ЖК. Spellings come back as the warehouse has them.
 */
function checkRequest(state: DemoState, input: RequestInput): { material: string; unit: string; toLabel: string } | { reason: string } {
  if (!(input.quantity > 0)) return { reason: "Количество должно быть больше нуля" };
  const material = input.material.trim();
  const unit = input.unit.trim();
  let toLabel = input.toLabel.trim();
  if (!material || !unit) return { reason: "Укажите материал и единицу измерения" };
  if (!state.projects.some((row) => row.id === input.fromProjectId)) return { reason: "Объект не найден" };
  if (input.type === "transfer") {
    const problem = transferProblem(state.projects, input.fromProjectId, toLabel);
    if (problem) return { reason: problem };
    toLabel = transferDestination(state.projects, toLabel)?.name ?? toLabel;
  } else if (!toLabel) {
    return { reason: "Укажите, куда идёт материал" };
  }
  const stock = findStockRow(state.stocks, input.fromProjectId, material);
  if (input.type === "purchase") return { material: stock?.material ?? material, unit, toLabel };
  if (!stock) return { reason: "Такого материала нет на складе объекта" };
  const mismatch = unitMismatch(stock.material, stock.unit, unit);
  if (mismatch) return { reason: mismatch };
  return { material: stock.material, unit: stock.unit, toLabel };
}

export interface DemoStore {
  getState: () => DemoState;
  subscribe: (listener: () => void) => () => void;
  reset: () => void;
  setRole: (role: Role) => void;
  markNotificationRead: (id: string) => Promise<ActionResult>;
  markAllRead: () => Promise<ActionResult>;
  clearReadNotifications: () => Promise<ActionResult>;
  toggleTask: (id: string) => Promise<ActionResult>;
  addTask: (input: { title: string; category: DemoState["tasks"][number]["category"]; bucket: DemoState["tasks"][number]["bucket"]; projectId?: string; phone?: string; assigneeId?: string }) => Promise<ActionResult>;
  assignTask: (id: string, assigneeId: string) => Promise<ActionResult>;
  editTask: (id: string, input: Partial<{ title: string; category: DemoState["tasks"][number]["category"]; bucket: DemoState["tasks"][number]["bucket"]; projectId: string; phone: string; assigneeId: string }>) => Promise<ActionResult>;
  removeTask: (id: string) => Promise<ActionResult>;
  moveLead: (id: string, stage: LeadStage) => Promise<ActionResult>;
  moveTask: (id: string, bucket: DemoState["tasks"][number]["bucket"]) => Promise<ActionResult>;
  addLead: (input: { clientName: string; phone: string; source: DemoState["leads"][number]["source"]; projectId: string; roomsLabel: string; budget: number; managerId: string }) => Promise<ActionResult>;
  updateLead: (id: string, input: { clientName: string; phone: string; source: DemoState["leads"][number]["source"]; projectId: string; roomsLabel: string; budget: number; managerId: string }) => Promise<ActionResult>;
  deleteLead: (id: string) => Promise<ActionResult>;
  addClient: (input: { fullName: string; phone: string; passportSeries: string; inn: string; address: string; birthDate?: string; passportIssuedBy?: string; passportIssuedAt?: string }) => Promise<ActionResult>;
  updateClient: (id: string, input: { fullName: string; phone: string; passportSeries: string; inn: string; address: string; note: string; birthDate?: string; passportIssuedBy?: string; passportIssuedAt?: string }) => Promise<ActionResult>;
  deleteClient: (id: string) => Promise<ActionResult>;
  terminateContract: (id: string, reason: string) => Promise<ActionResult>;
  bookUnit: (unitId: string) => Promise<ActionResult>;
  createContract: (input: { unitId: string; clientId: string; managerId: string; downPayment: number; installmentCount: number; firstDue: string; accountId?: string }) => Promise<ContractResult>;
  postPayment: (input: { contractId: string; amount: number; paidAt: string; paymentType: PaymentType; purpose: string; accountId?: string }) => Promise<ActionResult>;
  liquidatePayment: (id: string, reason: string) => Promise<ActionResult>;
  postCash: (input: { type: "income" | "expense" | "exchange" | "transfer"; accountId: string; counterAccountId?: string; projectId?: string; categoryId?: string; counterpartyId?: string; amount: number; currency: Currency; purpose: string; txDate: string }) => Promise<ActionResult>;
  liquidateCash: (id: string, reason: string) => Promise<ActionResult>;
  addRequisition: (input: { type: DemoState["requisitions"][number]["type"]; fromProjectId: string; toLabel: string; material: string; unit: string; quantity: number }) => Promise<ActionResult>;
  updateRequisition: (id: string, input: { type: DemoState["requisitions"][number]["type"]; fromProjectId: string; toLabel: string; material: string; unit: string; quantity: number }) => Promise<ActionResult>;
  deleteRequisition: (id: string) => Promise<ActionResult>;
  issueRequisition: (id: string) => Promise<ActionResult>;
  postInvoice: (input: { projectId: string; counterpartyId: string; supplierDoc: string; settlement: "debt" | "paid"; currency: Currency; material: string; unit: string; quantity: number; price: number; date: string; lines?: { material: string; unit: string; quantity: number; price: number }[]; accountId?: string; note?: string }) => Promise<ActionResult>;
  updateInvoice: (id: string, input: { supplierDoc: string; note: string }) => Promise<ActionResult>;
  cancelRequisition: (id: string) => Promise<ActionResult>;
  addStock: (input: { projectId: string; material: string; unit: string; quantity: number; avgPriceUsd: number; avgPriceTjs: number }) => Promise<ActionResult>;
  updateStock: (id: string, input: { material: string; unit: string; quantity: number; avgPriceUsd: number; avgPriceTjs: number }) => Promise<ActionResult>;
  deleteStock: (id: string) => Promise<ActionResult>;
  addAsset: (input: { name: string; inventoryNo: string; molId: string; location: string; projectId: string | null; bookValueTjs: number; depreciationTjs: number }) => Promise<ActionResult>;
  setPlannedBudget: (blockId: string, plannedBudgetTjs: number) => Promise<ActionResult>;
  setFacadeImage: (blockId: string, dataUrl: string | null) => Promise<ActionResult>;
  /** Vertical padding of the building inside the photo, as fractions of the image frame (0..0.45 each). */
  setFacadeFit: (blockId: string, fit: { top: number; bottom: number }) => Promise<ActionResult>;
  importUnits: (input: { blockId: string; rows: { entrance: number; floor: number; unitNumber: string; category: DemoState["units"][number]["category"]; rooms: number; areaSqm: number; pricePerSqm: number; currency: Currency }[] }) => Promise<ImportResult>;
  addUser: (input: { fullName: string; email: string; phone: string; role: Role; position: string; password: string }) => Promise<ActionResult>;
  login: (email: string, password: string) => Promise<ActionResult>;
  /** Adopts a session the API already verified, adding the account to the demo directory when it is not seeded. */
  signIn: (profile: { id: string; email: string; role: Role; name: string }) => void;
  changePassword: (current: string, next: string) => Promise<ActionResult>;
  logout: () => void;
  liquidateInvoice: (id: string, reason: string) => Promise<ActionResult>;
  verifyBlock: (blockId: string) => Promise<ActionResult>;
  setShowProgress: (blockId: string, value: boolean) => Promise<ActionResult>;
  toggleModule: (key: string, enabled: boolean) => Promise<ActionResult>;
  toggleRule: (id: string, active: boolean) => Promise<ActionResult>;
  setRuleThreshold: (id: string, thresholdUsd: number) => Promise<ActionResult>;
  /** The sell price is said in somoni per dollar (10,95); without it dollars are sold at the buy price. */
  addExchangeRate: (buyUsdToTjs: number, sellUsdToTjs?: number) => Promise<ActionResult>;
  payPayroll: (rowId: string) => Promise<ActionResult>;
  accrueHousing: (period: string, tariff: number) => Promise<ActionResult>;
  payHousing: (chargeId: string, amount: number, accountId?: string) => Promise<ActionResult>;
  addHousingRequest: (input: { unitId: string; text: string; phone: string }) => Promise<ActionResult>;
  closeHousingRequest: (id: string) => Promise<ActionResult>;
  loginPortal: (phone: string) => Promise<ActionResult>;
  logoutPortal: () => void;
  closePortalSession: (clientId: string) => Promise<ActionResult>;
  issuePortalAccess: (clientId: string) => Promise<PortalAccessResult>;
  addProject: (input: { name: string; address: string }) => Promise<ActionResult>;
  addBlock: (input: { projectId: string; name: string; floors: number; entrances: number }) => Promise<ActionResult>;
  addUnit: (input: { blockId: string; entrance: number; floor: number; unitNumber: string; category: DemoState["units"][number]["category"]; rooms: number; areaSqm: number; pricePerSqm: number; currency: Currency }) => Promise<ActionResult>;
  addEmployee: (input: { fullName: string; position: string; department: string; phone: string; salaryTjs: number }) => Promise<ActionResult>;
  addCounterparty: (input: { name: string; inn: string; contact: string; phone: string; specialty: string }) => Promise<ActionResult>;
  updateCounterparty: (id: string, input: { name: string; inn: string; contact: string; phone: string; specialty: string }) => Promise<ActionResult>;
  deleteCounterparty: (id: string) => Promise<ActionResult>;
  addAccount: (input: { name: string; type: DemoState["accounts"][number]["type"]; currency: Currency }) => Promise<ActionResult>;
  addCategory: (input: { name: string; kind: "income" | "expense" }) => Promise<ActionResult>;
  addSmsTemplate: (input: { name: string; channel: "sms" | "whatsapp"; body: string }) => Promise<ActionResult>;
  updateConstruction: (id: string, progressPct: number) => Promise<ActionResult>;
  addWork: (input: { blockId: string; stageName: string; plannedStart: string; plannedEnd: string; afterId?: string | null; offsetDays?: number; note?: string | null; costTjs?: number | null; responsibleId?: string | null }) => Promise<ActionResult>;
  updateWork: (id: string, input: Partial<Pick<ConstructionTask, "stageName" | "plannedStart" | "plannedEnd" | "factStart" | "factEnd" | "progressPct" | "note" | "costTjs" | "afterId" | "offsetDays" | "responsibleId">>) => Promise<ActionResult>;
  deleteWork: (id: string) => Promise<ActionResult>;
  moveWork: (id: string, deltaDays: number) => Promise<ActionResult>;
  setBlockForeman: (blockId: string, employeeId: string | null) => Promise<ActionResult>;
  /** Throws in the standard nine works the way a new block starts, if the block has none yet. */
  addTypicalSchedule: (blockId: string) => Promise<ActionResult>;
}

let state = createInitialState();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function patch(recipe: (draft: DemoState) => void) {
  const next = structuredClone(state);
  recipe(next);
  state = next;
  emit();
}

function actorName() {
  const user = state.users.find((item) => item.role === state.role);
  const employee = state.employees.find((item) => item.id === user?.employeeId);
  return employee?.fullName ?? "Директор";
}

function notify(draft: DemoState, partial: Omit<DemoState["notifications"][number], "id" | "at" | "read">) {
  draft.notifications.unshift({
    id: `nt-${draft.notifications.length + 1}-${partial.title.length}`,
    at: `${draft.today}T12:00:00`,
    read: false,
    ...partial,
  });
}

function ruleOn(draft: DemoState, event: RuleEvent) {
  return draft.rules.find((rule) => rule.eventType === event && rule.active);
}

type CashTx = DemoState["cashTx"][number];
type Payment = DemoState["payments"][number];
type Contract = DemoState["contracts"][number];

/** Cash account a client payment is booked to: the first cash account in the contract currency. */
function paymentAccount(draft: DemoState, currency: Currency) {
  return draft.accounts.find((row) => row.currency === currency && row.type === "cash");
}

function nextCashNumber(draft: DemoState): string {
  return `КО-${String(draft.cashTx.length + 1).padStart(4, "0")}`;
}

function dateOk(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return Number.isFinite(Date.parse(value));
}

/** Keeps the block's headline numbers in step with its works: average readiness and the running stage. */
function syncBlockFromWorks(draft: DemoState, blockId: string) {
  const rows = draft.construction.filter((item) => item.blockId === blockId);
  const block = draft.blocks.find((item) => item.id === blockId);
  if (!block || !rows.length) return;
  block.readinessPct = Math.round(rows.reduce((acc, item) => acc + item.progressPct, 0) / rows.length);
  const running = rows.find((item) => item.factStart && !item.factEnd);
  if (running) {
    block.currentStage = running.stageName;
    return;
  }
  const pending = rows.find((item) => item.progressPct < 100);
  if (pending) block.currentStage = pending.stageName;
}

/** Employee behind the signed-in user; a task assigned to them is «моя». */
function sessionEmployeeId(draft: DemoState): string | null {
  return draft.users.find((user) => user.id === draft.sessionUserId)?.employeeId ?? null;
}

/**
 * Books the cash order behind a client payment, so the journal and the payment cannot drift apart.
 * Returns the order's id (the value stored in payment.cashTxId), or null when the tenant has no
 * cash account in that currency.
 */
function postPaymentOrder(draft: DemoState, payment: Payment, contract: Contract, accountId?: string): string | null {
  const account = (accountId ? draft.accounts.find((row) => row.id === accountId) : undefined) ?? paymentAccount(draft, payment.currency);
  if (!account) return null;
  const id = `cash-${payment.id}`;
  account.balance = add2(account.balance, payment.amount);
  draft.cashTx.unshift({
    id,
    number: nextCashNumber(draft),
    txDate: payment.paidAt,
    type: "income",
    accountId: account.id,
    counterAccountId: null,
    projectId: draft.units.find((unit) => unit.id === contract.unitId)?.projectId ?? null,
    categoryId: null,
    contractId: contract.id,
    counterpartyId: null,
    currency: payment.currency,
    amount: payment.amount,
    exchangeRate: payment.exchangeRate,
    amountUsd: payment.amountUsd,
    amountTjs: payment.amountTjs,
    balanceAfter: account.balance,
    purpose: `Платёж по договору ${contract.number}`,
    status: "posted",
    liquidationReason: null,
    liquidatedBy: null,
    paymentId: payment.id,
  });
  return id;
}

/** Marks a cash order liquidated and reverses its balance effect once. */
function liquidateOrder(draft: DemoState, tx: CashTx, reason: string, actor: string): void {
  if (tx.status === "liquidated") return;
  tx.status = "liquidated";
  tx.liquidationReason = reason;
  tx.liquidatedBy = actor;
  const account = draft.accounts.find((row) => row.id === tx.accountId);
  if (account) {
    if (tx.type === "income") account.balance = round2(sub2(account.balance, tx.amount));
    else account.balance = add2(account.balance, tx.amount);
  }
  if ((tx.type === "transfer" || tx.type === "exchange") && tx.counterAccountId) {
    const target = draft.accounts.find((row) => row.id === tx.counterAccountId);
    if (target) {
      const incoming = tx.type === "exchange" ? (tx.currency === "USD" ? tx.amountTjs : tx.amountUsd) : tx.amount;
      target.balance = round2(sub2(target.balance, incoming));
    }
  }
}

/** Recomputes a contract's settlement status from its posted payments, in both directions. */
function settleContract(draft: DemoState, contract: Contract): void {
  if (contract.status === "terminated") return;
  const paid = draft.payments
    .filter((row) => row.contractId === contract.id && row.status === "posted")
    .reduce((acc, row) => add2(acc, row.amount), 0);
  const settled = paid >= contract.totalAmount - 0.001;
  contract.status = settled ? "completed" : "active";
  const unit = draft.units.find((row) => row.id === contract.unitId);
  if (unit && unit.status !== "reserved") unit.status = settled ? "sold" : "installment";
}

export const demoStore: DemoStore = {
  getState: () => state,
  subscribe: (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  reset: () => {
    state = createInitialState();
    emit();
  },
  setRole: (role) => patch((draft) => {
    draft.role = role;
  }),
  markNotificationRead: async (id) => {
    let found = false;
    patch((draft) => {
      const item = draft.notifications.find((row) => row.id === id);
      if (!item) return;
      found = true;
      item.read = true;
    });
    return found ? ok : fail("Уведомление не найдено");
  },
  markAllRead: async () => {
    patch((draft) => {
      for (const item of draft.notifications) item.read = true;
    });
    return ok;
  },
  clearReadNotifications: async () => {
    patch((draft) => {
      draft.notifications = draft.notifications.filter((item) => !item.read);
    });
    return ok;
  },
  toggleTask: async (id) => {
    let found = false;
    patch((draft) => {
      const task = draft.tasks.find((row) => row.id === id);
      if (!task) return;
      found = true;
      task.done = !task.done;
    });
    return found ? ok : fail("Задача не найдена");
  },
  addTask: async (input) => {
    const title = input.title.trim();
    if (!title) return fail("Нужно название задачи");
    patch((draft) => {
      const assigneeId = input.assigneeId?.trim() || "emp-dir";
      draft.tasks.unshift({
        id: `tk-${draft.tasks.length + 1}-${title.length}`,
        title,
        category: input.category,
        bucket: input.bucket,
        dueDate: bucketDueDate(draft.today, input.bucket),
        done: false,
        projectId: input.projectId ?? null,
        blockId: null,
        phone: input.phone ?? null,
        assigneeId,
        mine: assigneeId === sessionEmployeeId(draft),
      });
    });
    return ok;
  },
  assignTask: async (id, assigneeId) => {
    if (!state.employees.some((row) => row.id === assigneeId)) return fail("Сотрудник не найден");
    let found = false;
    patch((draft) => {
      const task = draft.tasks.find((row) => row.id === id);
      if (!task) return;
      found = true;
      task.assigneeId = assigneeId;
      task.mine = assigneeId === sessionEmployeeId(draft);
    });
    return found ? ok : fail("Задача не найдена");
  },
  moveLead: async (id, stage) => {
    let found = false;
    patch((draft) => {
      const lead = draft.leads.find((row) => row.id === id);
      if (!lead) return;
      found = true;
      lead.stage = stage;
    });
    return found ? ok : fail("Лид не найден");
  },
  moveTask: async (id, bucket) => {
    let found = false;
    patch((draft) => {
      const task = draft.tasks.find((row) => row.id === id);
      if (!task) return;
      found = true;
      task.bucket = bucket;
      task.dueDate = bucketDueDate(draft.today, bucket);
    });
    return found ? ok : fail("Задача не найдена");
  },
  editTask: async (id, input) => {
    let found = false;
    patch((draft) => {
      const task = draft.tasks.find((row) => row.id === id);
      if (!task) return;
      found = true;
      if (input.title !== undefined && input.title.trim()) task.title = input.title.trim();
      if (input.category !== undefined) task.category = input.category;
      if (input.bucket !== undefined) {
        task.bucket = input.bucket;
        if (!task.done) task.dueDate = bucketDueDate(draft.today, input.bucket);
      }
      if (input.projectId !== undefined) task.projectId = input.projectId || null;
      if (input.phone !== undefined) task.phone = input.phone || null;
      if (input.assigneeId !== undefined && input.assigneeId) {
        if (!draft.employees.some((row) => row.id === input.assigneeId)) return;
        task.assigneeId = input.assigneeId;
        task.mine = input.assigneeId === sessionEmployeeId(draft);
      }
    });
    return found ? ok : fail("Задача не найдена");
  },
  removeTask: async (id) => {
    let found = false;
    patch((draft) => {
      const index = draft.tasks.findIndex((row) => row.id === id);
      if (index < 0) return;
      found = true;
      draft.tasks.splice(index, 1);
    });
    return found ? ok : fail("Задача не найдена");
  },
  addLead: async (input) => {
    if (!input.clientName.trim() || !input.phone.trim()) return fail("Нужны имя и телефон лида");
    patch((draft) => {
      draft.leads.unshift({
        id: `ld-${draft.leads.length + 20}`,
        stage: "new",
        clientName: input.clientName.trim(),
        phone: input.phone.trim(),
        source: input.source,
        projectId: input.projectId,
        roomsLabel: input.roomsLabel,
        budget: input.budget,
        budgetCurrency: "USD",
        managerId: input.managerId,
        nextFollowupAt: draft.today,
        waiting: true,
        notes: [],
      });
    });
    return ok;
  },
  addClient: async (input) => {
    const fullName = input.fullName.trim();
    const phone = input.phone.trim();
    if (!fullName) return fail("Укажите ФИО");
    if (!phone) return fail("Укажите телефон");
    const phoneClash = state.clients.some((client) => client.phone === phone);
    const passportClash = input.passportSeries && state.clients.some((client) => client.passportSeries === input.passportSeries);
    if (phoneClash || passportClash) return fail("Клиент с таким телефоном или паспортом уже есть");
    patch((draft) => {
      draft.clients.unshift({
        id: `cl-new-${draft.clients.length}`,
        fullName,
        phone,
        birthDate: input.birthDate?.trim() ?? "",
        passportSeries: input.passportSeries,
        passportIssuedBy: input.passportIssuedBy?.trim() ?? "",
        passportIssuedAt: input.passportIssuedAt?.trim() ?? "",
        inn: input.inn,
        address: input.address,
        note: "",
        portalActive: false,
      });
    });
    return ok;
  },
  updateLead: async (id, input) => {
    const clientName = input.clientName.trim();
    const phone = input.phone.trim();
    if (!clientName || !phone) return fail("Укажите ФИО и телефон");
    if (!state.projects.some((row) => row.id === input.projectId)) return fail("Объект не найден");
    if (!state.employees.some((row) => row.id === input.managerId)) return fail("Сотрудник не найден");
    let found = false;
    patch((draft) => {
      const lead = draft.leads.find((row) => row.id === id);
      if (!lead) return;
      found = true;
      lead.clientName = clientName;
      lead.phone = phone;
      lead.source = input.source;
      lead.projectId = input.projectId;
      lead.roomsLabel = input.roomsLabel.trim();
      lead.budget = input.budget;
      lead.managerId = input.managerId;
    });
    return found ? ok : fail("Лид не найден");
  },
  deleteLead: async (id) => {
    if (!state.leads.some((row) => row.id === id)) return fail("Лид не найден");
    patch((draft) => {
      draft.leads = draft.leads.filter((row) => row.id !== id);
    });
    return ok;
  },
  updateClient: async (id, input) => {
    const fullName = input.fullName.trim();
    const phone = input.phone.trim();
    if (!fullName) return fail("Укажите ФИО");
    if (!phone) return fail("Укажите телефон");
    const passportSeries = input.passportSeries.trim();
    const clash = state.clients.some(
      (client) => client.id !== id && (client.phone === phone || (passportSeries !== "" && client.passportSeries === passportSeries)),
    );
    if (clash) return fail("Клиент с таким телефоном или паспортом уже есть");
    let found = false;
    patch((draft) => {
      const client = draft.clients.find((row) => row.id === id);
      if (!client) return;
      found = true;
      client.fullName = fullName;
      client.phone = phone;
      client.passportSeries = passportSeries;
      client.passportIssuedBy = input.passportIssuedBy?.trim() ?? "";
      client.passportIssuedAt = input.passportIssuedAt?.trim() ?? "";
      client.birthDate = input.birthDate?.trim() ?? "";
      client.inn = input.inn.trim();
      client.address = input.address.trim();
      client.note = input.note.trim();
    });
    return found ? ok : fail("Клиент не найден");
  },
  deleteClient: async (id) => {
    if (!state.clients.some((row) => row.id === id)) return fail("Клиент не найден");
    if (state.contracts.some((row) => row.clientId === id) || state.payments.some((row) => row.clientId === id)) {
      return fail("У клиента есть договоры или платежи: карточку нельзя удалить, история сохраняется");
    }
    patch((draft) => {
      draft.clients = draft.clients.filter((row) => row.id !== id);
      draft.portalSessions = draft.portalSessions.filter((row) => row.clientId !== id);
    });
    return ok;
  },
  terminateContract: async (id, reason) => {
    const text = reason.trim();
    if (!text) return fail("Нужна причина расторжения");
    const contract = state.contracts.find((row) => row.id === id);
    if (!contract) return fail("Договор не найден");
    if (contract.status === "terminated") return fail("Договор уже расторгнут");
    if (contract.status === "completed") return fail("Договор полностью оплачен: расторжение невозможно");
    patch((draft) => {
      const current = draft.contracts.find((row) => row.id === id);
      if (!current) return;
      current.status = "terminated";
      const unit = draft.units.find((row) => row.id === current.unitId);
      if (unit && unit.status === "installment") unit.status = "available";
      draft.audit.unshift({
        id: `au-${draft.audit.length + 1}`,
        at: `${draft.today}T12:00:00`,
        actor: actorName(),
        action: "terminate_contract",
        entity: "contract",
        entityId: id,
        reason: text,
      });
      notify(draft, {
        author: actorName(),
        title: "Договор расторгнут",
        body: `${current.number}: ${text}`,
        href: "/crm/contracts",
        critical: false,
        rule: false,
      });
    });
    return ok;
  },
  bookUnit: async (unitId) => {
    const unit = state.units.find((row) => row.id === unitId);
    if (!unit) return fail("Помещение не найдено");
    if (unit.status !== "available") return fail("Помещение уже занято");
    patch((draft) => {
      const row = draft.units.find((item) => item.id === unitId);
      if (row) row.status = "reserved";
    });
    return ok;
  },
  createContract: async (input) => {
    const unit = state.units.find((row) => row.id === input.unitId);
    const client = state.clients.find((row) => row.id === input.clientId);
    if (!unit) return { ok: false as const, reason: "Помещение не найдено" };
    if (!client) return { ok: false as const, reason: "Клиент не найден" };
    if (unit.status !== "available" && unit.status !== "reserved") return { ok: false as const, reason: "Помещение уже продано или оформляется" };
    const id = `ct-new-${unit.id}`;
    if (state.contracts.some((row) => row.id === id)) return { ok: false as const, reason: "Договор на это помещение уже есть" };
    const total = mul2(unit.areaSqm, unit.pricePerSqm);
    if (input.downPayment < 0 || input.downPayment > total) return { ok: false as const, reason: "Взнос не может быть больше суммы договора" };
    if (input.installmentCount < 0) return { ok: false as const, reason: "Число платежей не может быть отрицательным" };
    let created = false;
    patch((draft) => {
      const current = draft.units.find((row) => row.id === input.unitId);
      if (!current) return;
      const rate = rateOn(draft);
      const number = `ВД-2026-${String(draft.contracts.length + 1).padStart(3, "0")}`;
      const settled = input.downPayment >= total - 0.001;
      const contract: Contract = {
        id,
        number,
        unitId: current.id,
        clientId: input.clientId,
        managerId: input.managerId,
        signedDate: draft.today,
        currency: current.currency,
        exchangeRate: rate,
        totalAmount: total,
        downPayment: input.downPayment,
        status: settled ? "completed" : "active",
      };
      draft.contracts.unshift(contract);
      const rows = buildEqualSchedule(round2(sub2(total, input.downPayment)), input.installmentCount, input.firstDue);
      for (const row of rows) {
        draft.scheduleItems.push({
          id: `sch-${id}-${row.installmentNumber}`,
          contractId: id,
          installmentNumber: row.installmentNumber,
          dueDate: row.dueDate,
          plannedAmount: row.plannedAmount,
          paidAmount: 0,
        });
      }
      current.status = settled ? "sold" : "installment";
      if (input.downPayment > 0) {
        const eq = equivalents(input.downPayment, current.currency, rate);
        const payment: Payment = {
          id: `pay-${id}-down`,
          contractId: id,
          unitId: current.id,
          clientId: input.clientId,
          paidAt: draft.today,
          paymentType: "down",
          currency: current.currency,
          amount: input.downPayment,
          exchangeRate: rate,
          amountUsd: eq.usd,
          amountTjs: eq.tjs,
          purpose: "Первоначальный взнос",
          status: "posted",
          liquidationReason: null,
          liquidatedBy: null,
          liquidatedAt: null,
          cashTxId: null,
        };
        draft.payments.unshift(payment);
        payment.cashTxId = postPaymentOrder(draft, payment, contract);
      }
      reallocate(draft);
      created = true;
    });
    return created ? { ok: true as const, id } : { ok: false as const, reason: "Помещение не найдено" };
  },
  postPayment: async (input) => {
    if (!(input.amount > 0)) return fail("Сумма платежа должна быть больше нуля");
    const contract = state.contracts.find((row) => row.id === input.contractId);
    if (!contract) return fail("Договор не найден");
    if (contract.status === "terminated") return fail("Договор расторгнут: платежи не принимаются");
    const paid = state.payments
      .filter((row) => row.contractId === contract.id && row.status === "posted")
      .reduce((acc, row) => add2(acc, row.amount), 0);
    const remaining = Math.max(0, round2(sub2(contract.totalAmount, paid)));
    if (input.amount > remaining + 0.001) return fail(`Сумма больше остатка по договору: осталось ${remaining.toFixed(2)} ${contract.currency}`);
    const accountId = input.accountId ?? paymentAccount(state, contract.currency)?.id;
    if (!accountId) return fail(`Нет кассового счёта в ${contract.currency}. Добавьте его в справочнике «Счета».`);
    let posted = false;
    patch((draft) => {
      const current = draft.contracts.find((row) => row.id === input.contractId);
      if (!current || current.status === "terminated") return;
      const rate = rateOnAt(draft, input.paidAt);
      const eq = equivalents(input.amount, current.currency, rate);
      const payment: Payment = {
        id: `pay-${current.id}-${draft.payments.length}`,
        contractId: current.id,
        unitId: current.unitId,
        clientId: current.clientId,
        paidAt: input.paidAt,
        paymentType: input.paymentType,
        currency: current.currency,
        amount: input.amount,
        exchangeRate: rate,
        amountUsd: eq.usd,
        amountTjs: eq.tjs,
        purpose: input.purpose,
        status: "posted",
        liquidationReason: null,
        liquidatedBy: null,
        liquidatedAt: null,
        cashTxId: null,
      };
      draft.payments.unshift(payment);
      payment.cashTxId = postPaymentOrder(draft, payment, current, accountId);
      reallocate(draft);
      settleContract(draft, current);
      posted = true;
      const incomeRule = ruleOn(draft, "large_income");
      if (incomeRule?.thresholdUsd != null && eq.usd >= incomeRule.thresholdUsd) {
        notify(draft, {
          author: actorName(),
          title: "Крупный приход",
          body: `Платёж ${eq.usd.toFixed(2)} USD выше порога.`,
          href: "/crm/income",
          critical: true,
          rule: true,
        });
      }
    });
    return posted ? ok : fail("Договор не найден");
  },
  liquidatePayment: async (id, reason) => {
    const text = reason.trim();
    if (!text) return fail("Нужна причина ликвидации");
    const existing = state.payments.find((row) => row.id === id);
    if (!existing) return fail("Платёж не найден");
    if (existing.status === "liquidated") return fail("Платёж уже ликвидирован");
    patch((draft) => {
      const payment = draft.payments.find((row) => row.id === id);
      if (!payment) return;
      payment.status = "liquidated";
      payment.liquidationReason = text;
      payment.liquidatedBy = actorName();
      payment.liquidatedAt = `${draft.today}T12:00:00`;
      const order = payment.cashTxId ? draft.cashTx.find((row) => row.id === payment.cashTxId) : undefined;
      if (order) {
        liquidateOrder(draft, order, text, payment.liquidatedBy);
      } else {
        // Seeded demo payments predate the cash-order link: reverse their cash account directly.
        const account = paymentAccount(draft, payment.currency);
        if (account) account.balance = round2(sub2(account.balance, payment.amount));
      }
      const contract = payment.contractId ? draft.contracts.find((row) => row.id === payment.contractId) : undefined;
      reallocate(draft);
      if (contract) settleContract(draft, contract);
      draft.audit.unshift({
        id: `au-${draft.audit.length + 1}`,
        at: `${draft.today}T12:00:00`,
        actor: actorName(),
        action: "liquidate_payment",
        entity: "payment",
        entityId: id,
        reason: text,
      });
      if (ruleOn(draft, "payment_liquidated")) {
        notify(draft, {
          author: actorName(),
          title: "Ликвидирован платёж",
          body: text,
          href: "/crm/income",
          critical: true,
          rule: true,
        });
      }
    });
    return ok;
  },
  postCash: async (input) => {
    if (!(input.amount > 0)) return fail("Сумма должна быть больше нуля");
    const account = state.accounts.find((row) => row.id === input.accountId);
    if (!account) return fail("Счёт не найден");
    if (account.currency !== input.currency) return fail(`Счёт «${account.name}» в ${account.currency}, операция в ${input.currency}`);
    const twoSided = input.type === "transfer" || input.type === "exchange";
    if (twoSided) {
      if (!input.counterAccountId) return fail("Выберите второй счёт");
      if (input.counterAccountId === input.accountId) return fail("Счета операции должны различаться");
      const target = state.accounts.find((row) => row.id === input.counterAccountId);
      if (!target) return fail("Второй счёт не найден");
      if (input.type === "exchange" && target.currency === account.currency) return fail("Обмен возможен только между счетами в разных валютах");
      if (input.type === "transfer" && target.currency !== account.currency) return fail("Перевод возможен только между счетами в одной валюте");
    }
    if ((input.type === "expense" || twoSided) && account.balance < input.amount - 0.001) {
      return fail(`Недостаточно средств: на счёте ${formatMoney(account.balance, account.currency)}`);
    }
    let posted = false;
    patch((draft) => {
      const current = draft.accounts.find((row) => row.id === input.accountId);
      if (!current) return;
      const quotes = quotesOnAt(draft, input.txDate);
      const eq = equivalents(input.amount, input.currency, quotes.buy);
      // An exchange is a trade, not a valuation: selling somoni is priced by the office's own sell quote, and the row
      // keeps that traded price so its two legs and its rate snapshot stay mutually consistent (same as the API).
      const legs = input.type === "exchange" ? exchangeLegs(input.amount, input.currency, quotes) : null;
      const rate = legs ? legs.rate : quotes.buy;
      const usd = legs ? legs.usd : eq.usd;
      const id = `cash-new-${draft.cashTx.length + 1}`;
      if (input.type === "expense") current.balance = round2(sub2(current.balance, input.amount));
      if (input.type === "income") current.balance = add2(current.balance, input.amount);
      if ((input.type === "transfer" || input.type === "exchange") && input.counterAccountId) {
        const target = draft.accounts.find((row) => row.id === input.counterAccountId);
        current.balance = round2(sub2(current.balance, input.amount));
        if (target) {
          const incoming = legs ? legs.incoming : input.amount;
          target.balance = add2(target.balance, incoming);
        }
      }
      draft.cashTx.unshift({
        id,
        number: nextCashNumber(draft),
        txDate: input.txDate,
        type: input.type,
        accountId: input.accountId,
        counterAccountId: input.counterAccountId ?? null,
        projectId: input.projectId ?? null,
        categoryId: input.categoryId ?? null,
        contractId: null,
        counterpartyId: input.counterpartyId ?? null,
        currency: input.currency,
        amount: input.amount,
        exchangeRate: rate,
        amountUsd: usd,
        amountTjs: eq.tjs,
        balanceAfter: current.balance,
        purpose: input.purpose,
        status: "posted",
        liquidationReason: null,
        liquidatedBy: null,
        paymentId: null,
      });
      posted = true;
      if (input.type === "expense" && ruleOn(draft, "large_expense")?.thresholdUsd != null && eq.usd >= (ruleOn(draft, "large_expense")?.thresholdUsd ?? 0)) {
        notify(draft, { author: actorName(), title: "Крупный расход", body: input.purpose, href: "/crm/cashbox", critical: true, rule: true });
      }
      if (input.type === "income" && ruleOn(draft, "large_income")?.thresholdUsd != null && eq.usd >= (ruleOn(draft, "large_income")?.thresholdUsd ?? 0)) {
        notify(draft, { author: actorName(), title: "Крупный приход", body: input.purpose, href: "/crm/receipts", critical: true, rule: true });
      }
    });
    return posted ? ok : fail("Счёт не найден");
  },
  liquidateCash: async (id, reason) => {
    const text = reason.trim();
    if (!text) return fail("Нужна причина ликвидации");
    const existing = state.cashTx.find((row) => row.id === id);
    if (!existing) return fail("Ордер не найден");
    if (existing.status === "liquidated") return fail("Ордер уже ликвидирован");
    patch((draft) => {
      const tx = draft.cashTx.find((row) => row.id === id);
      if (!tx) return;
      const actor = actorName();
      liquidateOrder(draft, tx, text, actor);
      const chargeId = housingChargeOfOrder(tx);
      if (chargeId) {
        const charge = draft.housingCharges.find((row) => row.id === chargeId);
        if (charge) charge.paid = round2(Math.max(0, sub2(charge.paid, tx.amount)));
      }
      // The order is the cash leg of a payment or a payroll payout: cancelling it cancels that record too.
      if (tx.paymentId) {
        const payment = draft.payments.find((row) => row.id === tx.paymentId);
        if (payment && payment.status !== "liquidated") {
          payment.status = "liquidated";
          payment.liquidationReason = text;
          payment.liquidatedBy = actor;
          payment.liquidatedAt = `${draft.today}T12:00:00`;
          const contract = payment.contractId ? draft.contracts.find((row) => row.id === payment.contractId) : undefined;
          reallocate(draft);
          if (contract) settleContract(draft, contract);
        }
      }
      const payrollRowId = payrollRowOfOrder(tx);
      if (payrollRowId) {
        const row = draft.payroll.find((item) => item.id === payrollRowId);
        if (row) row.paid = false;
      }
      draft.audit.unshift({
        id: `au-${draft.audit.length + 1}`,
        at: `${draft.today}T12:00:00`,
        actor,
        action: "liquidate_cash",
        entity: "cash",
        entityId: id,
        reason: text,
      });
      if (ruleOn(draft, "cash_order_liquidated")) {
        notify(draft, { author: actor, title: "Ликвидирован кассовый ордер", body: `${tx.number}: ${text}`, href: "/crm/cashbox", critical: true, rule: true });
      }
    });
    return ok;
  },
  addRequisition: async (input) => {
    const checked = checkRequest(state, input);
    if ("reason" in checked) return fail(checked.reason);
    patch((draft) => {
      const stock = findStockRow(draft.stocks, input.fromProjectId, checked.material);
      draft.requisitions.unshift({
        id: `req-${draft.requisitions.length + 10}`,
        number: `ЗС-${String(draft.requisitions.length + 20).padStart(3, "0")}`,
        date: draft.today,
        type: input.type,
        fromProjectId: input.fromProjectId,
        toLabel: checked.toLabel,
        amountUsd: stock ? mul2(input.quantity, stock.avgPriceUsd) : 0,
        amountTjs: stock ? mul2(input.quantity, stock.avgPriceTjs) : 0,
        createdBy: actorName(),
        issuedBy: null,
        status: "open",
        lines: [{ material: checked.material, unit: checked.unit, quantity: input.quantity }],
      });
    });
    return ok;
  },
  updateRequisition: async (id, input) => {
    const req = state.requisitions.find((row) => row.id === id);
    if (!req) return fail("Заявка не найдена");
    if (req.status !== "open") return fail("Заявка уже обработана");
    const checked = checkRequest(state, input);
    if ("reason" in checked) return fail(checked.reason);
    let changed = false;
    patch((draft) => {
      const current = draft.requisitions.find((row) => row.id === id);
      if (!current || current.status !== "open") return;
      const stock = findStockRow(draft.stocks, input.fromProjectId, checked.material);
      current.type = input.type;
      current.fromProjectId = input.fromProjectId;
      current.toLabel = checked.toLabel;
      current.amountUsd = stock ? mul2(input.quantity, stock.avgPriceUsd) : 0;
      current.amountTjs = stock ? mul2(input.quantity, stock.avgPriceTjs) : 0;
      current.lines = [{ material: checked.material, unit: checked.unit, quantity: input.quantity }];
      changed = true;
    });
    return changed ? ok : fail("Заявка уже обработана");
  },
  deleteRequisition: async (id) => {
    const req = state.requisitions.find((row) => row.id === id);
    if (!req) return fail("Заявка не найдена");
    if (req.status !== "open") return fail("Обработанную заявку нельзя удалить: история сохраняется");
    patch((draft) => {
      draft.requisitions = draft.requisitions.filter((row) => row.id !== id);
    });
    return ok;
  },
  issueRequisition: async (id) => {
    const req = state.requisitions.find((row) => row.id === id);
    if (!req) return fail("Заявка не найдена");
    if (req.status !== "open") return fail("Заявка уже обработана");
    // A purchase request only goes to the supplier: the material arrives through an invoice, not from stock.
    let destination: { id: string; name: string } | null = null;
    if (req.type === "transfer") {
      const problem = transferProblem(state.projects, req.fromProjectId, req.toLabel);
      if (problem) return fail(`${problem}: заявку ${req.number} нужно изменить`);
      destination = transferDestination(state.projects, req.toLabel);
    }
    if (req.type !== "purchase") {
      // Everything is checked before anything moves: a request is issued whole or not at all.
      for (const need of quantityByMaterial(req.lines).values()) {
        const stock = findStockRow(state.stocks, req.fromProjectId, need.material);
        const available = stock?.quantity ?? 0;
        if (!stock || available < need.quantity - 0.0005) {
          const unit = stock?.unit ?? req.lines.find((line) => materialKey(line.material) === materialKey(need.material))?.unit ?? "";
          return fail(`Недостаточно «${need.material}» на складе: есть ${formatQty(available)} ${unit}, нужно ${formatQty(need.quantity)} ${unit}`.replace(/\s+$/, ""));
        }
      }
      for (const line of req.lines) {
        const stock = findStockRow(state.stocks, req.fromProjectId, line.material);
        if (!stock) continue;
        const mismatch = unitMismatch(stock.material, stock.unit, line.unit);
        if (mismatch) return fail(mismatch);
        const target = destination ? findStockRow(state.stocks, destination.id, line.material) : null;
        if (destination && target && !sameUnit(target.unit, stock.unit)) {
          return fail(`«${target.material}» на складе ${destination.name} в «${target.unit}», а перемещается в «${stock.unit}»: единицы должны совпадать`);
        }
      }
    }
    const into = destination;
    patch((draft) => {
      const current = draft.requisitions.find((row) => row.id === id);
      if (!current || current.status !== "open") return;
      current.status = "issued";
      current.issuedBy = actorName();
      if (current.type === "purchase") return;
      // Valued at the average of the moment the material leaves, not of the day the request was written.
      let amountUsd = 0;
      let amountTjs = 0;
      for (const line of current.lines) {
        const stock = findStockRow(draft.stocks, current.fromProjectId, line.material);
        if (!stock) continue;
        stock.quantity = round3(stock.quantity - line.quantity);
        amountUsd = add2(amountUsd, mul2(line.quantity, stock.avgPriceUsd));
        amountTjs = add2(amountTjs, mul2(line.quantity, stock.avgPriceTjs));
        if (!into) continue;
        const target = findStockRow(draft.stocks, into.id, line.material);
        if (target) {
          const nextQty = round3(target.quantity + line.quantity);
          target.avgPriceUsd = round4((target.quantity * target.avgPriceUsd + line.quantity * stock.avgPriceUsd) / nextQty);
          target.avgPriceTjs = round4((target.quantity * target.avgPriceTjs + line.quantity * stock.avgPriceTjs) / nextQty);
          target.quantity = nextQty;
        } else {
          draft.stocks.push({
            id: `st-${draft.stocks.length + 10}`,
            projectId: into.id,
            material: stock.material,
            unit: stock.unit,
            quantity: line.quantity,
            avgPriceUsd: stock.avgPriceUsd,
            avgPriceTjs: stock.avgPriceTjs,
          });
        }
      }
      current.amountUsd = amountUsd;
      current.amountTjs = amountTjs;
    });
    return ok;
  },
  postInvoice: async (input) => {
    const sourceLines = input.lines?.length
      ? input.lines
      : [{ material: input.material, unit: input.unit, quantity: input.quantity, price: input.price }];
    if (sourceLines.length === 0) return fail("Добавьте хотя бы одну позицию");
    for (const line of sourceLines) {
      if (!line.material.trim() || !line.unit.trim()) return fail("Укажите материал и единицу измерения");
      if (!(line.quantity > 0)) return fail("Количество должно быть больше нуля");
      if (line.price < 0) return fail("Цена не может быть отрицательной");
    }
    if (!state.projects.some((row) => row.id === input.projectId)) return fail("Объект не найден");
    if (!state.counterparties.some((row) => row.id === input.counterpartyId)) return fail("Контрагент не найден");
    // Lines spelled as the warehouse spells them; a unit that disagrees with the stock's is refused (API: placeLines).
    const seen = new Map<string, { material: string; unit: string }>();
    const placed: typeof sourceLines = [];
    for (const line of sourceLines) {
      const material = line.material.trim();
      const unit = line.unit.trim();
      const kept = findStockRow(state.stocks, input.projectId, material) ?? seen.get(materialKey(material)) ?? null;
      if (!kept) {
        seen.set(materialKey(material), { material, unit });
        placed.push({ ...line, material, unit });
        continue;
      }
      const mismatch = unitMismatch(kept.material, kept.unit, unit);
      if (mismatch) return fail(mismatch);
      placed.push({ ...line, material: kept.material, unit: kept.unit });
    }
    const rate = rateOnAt(state, input.date);
    const amount = placed.reduce((sum, line) => add2(sum, mul2(line.quantity, line.price)), 0);
    const eq = equivalents(amount, input.currency, rate);
    const account = input.settlement === "paid"
      ? (input.accountId ? state.accounts.find((row) => row.id === input.accountId) : state.accounts.find((row) => row.currency === input.currency && row.type === "cash") ?? state.accounts.find((row) => row.currency === input.currency))
      : null;
    if (input.settlement === "paid") {
      if (!account) return fail(`Нет счёта в ${input.currency} для оплаты накладной`);
      if (account.currency !== input.currency) return fail(`Счёт «${account.name}» в ${account.currency}, накладная в ${input.currency}`);
      if (account.balance < amount - 0.001) return fail(`Недостаточно средств на счёте «${account.name}»: есть ${account.balance.toFixed(2)} ${input.currency}`);
    }
    const seq = state.invoices.length + 10;
    const invoiceId = `inv-${seq}`;
    const number = `ПН-${String(seq).padStart(3, "0")}`;
    patch((draft) => {
      draft.invoices.unshift({
        id: invoiceId,
        number,
        date: input.date,
        projectId: input.projectId,
        supplierDoc: input.supplierDoc,
        counterpartyId: input.counterpartyId,
        settlement: input.settlement,
        currency: input.currency,
        amount,
        exchangeRate: rate,
        amountUsd: eq.usd,
        amountTjs: eq.tjs,
        note: input.note?.trim() ?? "",
        status: "posted",
        liquidationReason: null,
        lines: placed.map((line) => ({ ...line, currency: input.currency })),
      });
      for (const line of placed) {
        const priceUsd = input.currency === "USD" ? line.price : round2(line.price / rate);
        const priceTjs = input.currency === "TJS" ? line.price : mul2(line.price, rate);
        const stock = findStockRow(draft.stocks, input.projectId, line.material);
        if (!stock) {
          draft.stocks.push({
            id: `st-${draft.stocks.length + 10}`,
            projectId: input.projectId,
            material: line.material,
            unit: line.unit,
            quantity: line.quantity,
            avgPriceUsd: priceUsd,
            avgPriceTjs: priceTjs,
          });
        } else {
          const nextQty = round3(stock.quantity + line.quantity);
          stock.avgPriceUsd = round4((stock.quantity * stock.avgPriceUsd + line.quantity * priceUsd) / nextQty);
          stock.avgPriceTjs = round4((stock.quantity * stock.avgPriceTjs + line.quantity * priceTjs) / nextQty);
          stock.quantity = nextQty;
        }
      }
      if (account) {
        const target = draft.accounts.find((row) => row.id === account.id);
        if (target) target.balance = round2(sub2(target.balance, amount));
        draft.cashTx.unshift({
          id: `cash-inv-${invoiceId}`,
          number: nextCashNumber(draft),
          txDate: input.date,
          type: "expense",
          accountId: account.id,
          counterAccountId: null,
          projectId: input.projectId,
          categoryId: "cat-mat",
          contractId: null,
          counterpartyId: input.counterpartyId,
          currency: input.currency,
          amount,
          exchangeRate: rate,
          amountUsd: eq.usd,
          amountTjs: eq.tjs,
          balanceAfter: target?.balance ?? 0,
          purpose: `Оплата накладной ${number} (${input.supplierDoc.trim()})`,
          status: "posted",
          liquidationReason: null,
          liquidatedBy: null,
          paymentId: null,
        });
      }
    });
    return ok;
  },
  updateInvoice: async (id, input) => {
    const invoice = state.invoices.find((row) => row.id === id);
    if (!invoice) return fail("Накладная не найдена");
    if (invoice.status !== "posted") return fail("Ликвидированную накладную нельзя изменить");
    const supplierDoc = input.supplierDoc.trim();
    if (!supplierDoc) return fail("Укажите входящий номер");
    patch((draft) => {
      const current = draft.invoices.find((row) => row.id === id);
      if (!current) return;
      current.supplierDoc = supplierDoc;
      current.note = input.note.trim();
    });
    return ok;
  },
  liquidateInvoice: async (id, reason) => {
    const text = reason.trim();
    if (!text) return fail("Нужна причина ликвидации");
    const invoice = state.invoices.find((row) => row.id === id);
    if (!invoice) return fail("Накладная не найдена");
    if (invoice.status === "liquidated") return fail("Накладная уже ликвидирована");
    // Counted per material: the same material on two lines must be on the shelf twice over.
    for (const need of quantityByMaterial(invoice.lines).values()) {
      const stock = findStockRow(state.stocks, invoice.projectId, need.material);
      if (!stock) return fail(`«${need.material}» больше нет на складе этого ЖК (позицию удалили или переименовали): ликвидировать приход нельзя`);
      const line = invoice.lines.find((row) => materialKey(row.material) === materialKey(need.material));
      if (line && !sameUnit(stock.unit, line.unit)) return fail(`«${stock.material}» на складе теперь в «${stock.unit}», а пришёл в «${line.unit}»: ликвидировать приход нельзя`);
      if (stock.quantity < need.quantity - 0.0005) {
        return fail(`Материал «${need.material}» уже списан со склада: осталось ${formatQty(stock.quantity)} ${stock.unit}, а пришло ${formatQty(need.quantity)} ${stock.unit}. Ликвидировать приход нельзя`);
      }
    }
    patch((draft) => {
      const current = draft.invoices.find((row) => row.id === id);
      if (!current || current.status === "liquidated") return;
      current.status = "liquidated";
      current.liquidationReason = text;
      for (const line of current.lines) {
        const stock = findStockRow(draft.stocks, current.projectId, line.material);
        if (!stock) continue;
        const priceUsd = current.currency === "USD" ? line.price : round2(line.price / current.exchangeRate);
        const priceTjs = current.currency === "TJS" ? line.price : mul2(line.price, current.exchangeRate);
        const restQty = round3(stock.quantity - line.quantity);
        if (restQty <= 0) {
          stock.quantity = 0;
          stock.avgPriceUsd = 0;
          stock.avgPriceTjs = 0;
          continue;
        }
        // Exact inverse of the weighted average applied on posting; the average keeps 4 decimals so a
        // post/liquidate round trip returns to the same book value.
        stock.avgPriceUsd = round4((stock.quantity * stock.avgPriceUsd - line.quantity * priceUsd) / restQty);
        stock.avgPriceTjs = round4((stock.quantity * stock.avgPriceTjs - line.quantity * priceTjs) / restQty);
        stock.quantity = restQty;
      }
      const cashOrder = draft.cashTx.find((row) => row.id === `cash-inv-${id}`);
      if (cashOrder) liquidateOrder(draft, cashOrder, text, actorName());
      draft.audit.unshift({
        id: `au-${draft.audit.length + 1}`,
        at: `${draft.today}T12:00:00`,
        actor: actorName(),
        action: "liquidate_invoice",
        entity: "invoice",
        entityId: id,
        reason: text,
      });
      notify(draft, { author: actorName(), title: "Ликвидирована накладная", body: text, href: "/crm/invoices", critical: true, rule: true });
    });
    return ok;
  },
  cancelRequisition: async (id) => {
    const req = state.requisitions.find((row) => row.id === id);
    if (!req) return fail("Заявка не найдена");
    if (req.status !== "open") return fail("Заявка уже обработана");
    patch((draft) => {
      const current = draft.requisitions.find((row) => row.id === id);
      if (current && current.status === "open") current.status = "cancelled";
    });
    return ok;
  },
  addStock: async (input) => {
    const material = input.material.trim();
    const unit = input.unit.trim();
    if (!material || !unit) return fail("Укажите материал и единицу измерения");
    if (input.quantity < 0 || input.avgPriceUsd < 0 || input.avgPriceTjs < 0) return fail("Количество и цены не могут быть отрицательными");
    if (!state.projects.some((row) => row.id === input.projectId)) return fail("Объект не найден");
    const clash = findStockRow(state.stocks, input.projectId, material);
    if (clash) return fail(`«${clash.material}» уже есть на складе объекта`);
    patch((draft) => {
      draft.stocks.push({
        id: `st-${draft.stocks.length + 10}`,
        projectId: input.projectId,
        material,
        unit,
        quantity: input.quantity,
        avgPriceUsd: input.avgPriceUsd,
        avgPriceTjs: input.avgPriceTjs,
      });
    });
    return ok;
  },
  updateStock: async (id, input) => {
    const stock = state.stocks.find((row) => row.id === id);
    if (!stock) return fail("Позиция склада не найдена");
    const material = input.material.trim();
    const unit = input.unit.trim();
    if (!material || !unit) return fail("Укажите материал и единицу измерения");
    if (input.quantity < 0 || input.avgPriceUsd < 0 || input.avgPriceTjs < 0) return fail("Количество и цены не могут быть отрицательными");
    if (material !== stock.material && state.stocks.some((row) => row.id !== id && row.projectId === stock.projectId && materialKey(row.material) === materialKey(material))) {
      return fail("Такой материал уже есть на складе объекта");
    }
    // A new name would cut the link to the documents that still name the old one (API: updateStock).
    if (materialKey(material) !== materialKey(stock.material)) {
      const key = materialKey(stock.material);
      const request = state.requisitions.find((row) => row.status === "open" && row.fromProjectId === stock.projectId && row.lines.some((line) => materialKey(line.material) === key));
      if (request) return fail(`Название не изменить: на «${stock.material}» открыта заявка ${request.number}`);
      const invoice = state.invoices.find((row) => row.status === "posted" && row.projectId === stock.projectId && row.lines.some((line) => materialKey(line.material) === key));
      if (invoice) return fail(`Название не изменить: «${stock.material}» пришёл накладной ${invoice.number}, и связь с ней потеряется`);
    }
    patch((draft) => {
      const current = draft.stocks.find((row) => row.id === id);
      if (!current) return;
      const note = stockChangeNote(current, { material, unit, quantity: input.quantity, avgPriceUsd: input.avgPriceUsd, avgPriceTjs: input.avgPriceTjs });
      current.material = material;
      current.unit = unit;
      current.quantity = input.quantity;
      current.avgPriceUsd = input.avgPriceUsd;
      current.avgPriceTjs = input.avgPriceTjs;
      // The journal shows a corrected balance as before → after, as in the live CRM.
      draft.audit.unshift({ id: `au-${draft.audit.length + 1}`, at: `${draft.today}T12:00:00`, actor: actorName(), action: "update_stock", entity: "stock", entityId: id, reason: note });
    });
    return ok;
  },
  deleteStock: async (id) => {
    const stock = state.stocks.find((row) => row.id === id);
    if (!stock) return fail("Позиция склада не найдена");
    const key = materialKey(stock.material);
    const open = state.requisitions.find((row) => row.status === "open" && row.fromProjectId === stock.projectId && row.lines.some((line) => materialKey(line.material) === key));
    if (open) return fail(`Есть открытая заявка ${open.number}: сначала отпустите или отмените её`);
    patch((draft) => {
      draft.stocks = draft.stocks.filter((row) => row.id !== id);
    });
    return ok;
  },

  verifyBlock: async (blockId) => {
    if (!state.blocks.some((row) => row.id === blockId)) return fail("Блок не найден");
    patch((draft) => {
      const block = draft.blocks.find((row) => row.id === blockId);
      if (!block) return;
      block.lastVerifiedAt = draft.today;
      notify(draft, { author: actorName(), title: "График проверен", body: `${block.name}: без изменений`, href: "/crm/schedule", critical: false, rule: false });
    });
    return ok;
  },
  setShowProgress: async (blockId, value) => {
    if (!state.blocks.some((row) => row.id === blockId)) return fail("Блок не найден");
    patch((draft) => {
      const block = draft.blocks.find((row) => row.id === blockId);
      if (block) block.showProgressToBuyers = value;
    });
    return ok;
  },
  toggleModule: async (key, enabled) => {
    patch((draft) => {
      draft.modules[key] = enabled;
    });
    return ok;
  },
  toggleRule: async (id, active) => {
    if (!state.rules.some((row) => row.id === id)) return fail("Правило не найдено");
    patch((draft) => {
      const rule = draft.rules.find((row) => row.id === id);
      if (rule) rule.active = active;
    });
    return ok;
  },
  setRuleThreshold: async (id, thresholdUsd) => {
    if (thresholdUsd < 0) return fail("Порог не может быть отрицательным");
    if (!state.rules.some((row) => row.id === id)) return fail("Правило не найдено");
    patch((draft) => {
      const rule = draft.rules.find((row) => row.id === id);
      if (rule) rule.thresholdUsd = thresholdUsd;
    });
    return ok;
  },
  addExchangeRate: async (buyUsdToTjs, sellUsdToTjs) => {
    if (!(buyUsdToTjs > 0)) return fail("Курс должен быть больше нуля");
    if (sellUsdToTjs !== undefined && !(sellUsdToTjs > 0)) return fail("Курс продажи должен быть больше нуля");
    const sell = sellUsdToTjs === undefined ? sellOf(buyUsdToTjs) : sellQuoteOf(sellUsdToTjs);
    const spread = rateSpreadProblem(buyUsdToTjs, sell);
    if (spread) return fail(spread);
    patch((draft) => {
      const user = draft.users.find((item) => item.id === draft.sessionUserId);
      draft.rates.push({
        id: `fx-${draft.rates.length + 1}`,
        effectiveFrom: `${draft.today}T12:00:00`,
        buyUsdToTjs,
        sellTjsToUsd: sell,
        createdBy: user?.email ?? "director@samad.demo",
      });
      draft.audit.unshift({
        id: `au-${draft.audit.length + 1}`,
        at: `${draft.today}T12:00:00`,
        actor: actorName(),
        action: "exchange_rate",
        entity: "rate",
        entityId: `fx-${draft.rates.length}`,
        reason: rateNote(buyUsdToTjs, sell),
      });
    });
    return ok;
  },
  payPayroll: async (rowId) => {
    const row = state.payroll.find((item) => item.id === rowId);
    if (!row) return fail("Строка ведомости не найдена");
    if (row.paid) return fail("Строка уже выплачена");
    const net = round2(row.baseSalary + row.bonus - row.advance - row.deduction);
    if (net <= 0) return fail("Нечего выплачивать: итог строки нулевой или отрицательный");
    const bank = state.accounts.find((item) => item.id === PAYROLL_ACCOUNT_ID);
    if (!bank) return fail("Нет банковского счёта в TJS для выплаты");
    if (bank.balance < net - 0.001) return fail(`Недостаточно средств на счёте «${bank.name}»: есть ${formatMoney(bank.balance, "TJS")}, к выплате ${formatMoney(net, "TJS")}`);
    patch((draft) => {
      const current = draft.payroll.find((item) => item.id === rowId);
      if (!current || current.paid) return;
      current.paid = true;
      const account = draft.accounts.find((item) => item.id === PAYROLL_ACCOUNT_ID);
      if (account) account.balance = round2(sub2(account.balance, net));
      const employee = draft.employees.find((item) => item.id === current.employeeId);
      const rate = rateOn(draft);
      draft.cashTx.unshift({
        // Своё id на каждую выплату: ликвидированный ордер прошлой выплаты остаётся в журнале рядом с новым.
        id: `cash-payr-${current.id}-${draft.cashTx.length + 1}`,
        // Тот же ряд КО-NNNN, что у остальных ордеров и у API: номер из id сотрудника повторялся при второй выплате.
        number: nextCashNumber(draft),
        txDate: draft.today,
        type: "expense",
        accountId: PAYROLL_ACCOUNT_ID,
        counterAccountId: null,
        projectId: null,
        categoryId: "cat-salary",
        contractId: null,
        counterpartyId: null,
        currency: "TJS",
        amount: net,
        exchangeRate: rate,
        amountUsd: round2(net / rate),
        amountTjs: net,
        balanceAfter: account?.balance ?? 0,
        purpose: `Зарплата ${employee?.fullName ?? ""} за ${periodLabel(current.period)}`,
        status: "posted",
        liquidationReason: null,
        liquidatedBy: null,
        paymentId: payrollOrderLink(current.id),
      });
    });
    return ok;
  },
  accrueHousing: async (period, tariff) => {
    const problem = housingPeriodProblem(period, state.today) ?? housingTariffProblem(tariff);
    if (problem) return fail(problem);
    // "Nothing to accrue" has two different causes and the office must be told which one it is.
    const billable = housingBillable(state.units, state.blocks);
    if (billable.length === 0) return fail("Нет сданных помещений: начислять не за что");
    const already = (unitId: string) => state.housingCharges.some((row) => row.id === `h-${unitId}-${period}`);
    const done = `За ${periodLabel(period)} квартплата уже начислена всем сданным помещениям`;
    if (billable.every((unit) => already(unit.id))) return fail(done);
    let created = 0;
    patch((draft) => {
      for (const unit of billable) {
        const id = `h-${unit.id}-${period}`;
        if (draft.housingCharges.some((row) => row.id === id)) continue;
        draft.housingCharges.push({
          id,
          unitId: unit.id,
          period,
          areaSqm: unit.areaSqm,
          tariffPerSqm: tariff,
          charged: mul2(unit.areaSqm, tariff),
          paid: 0,
        });
        created += 1;
      }
    });
    return created > 0 ? ok : fail(done);
  },
  payHousing: async (chargeId, amount, accountId) => {
    if (!(amount > 0)) return fail("Сумма должна быть больше нуля");
    const row = state.housingCharges.find((item) => item.id === chargeId);
    if (!row) return fail("Начисление не найдено");
    const problem = housingPayProblem(amount, round2(sub2(row.charged, row.paid)));
    if (problem) return fail(problem);
    const account = accountId
      ? state.accounts.find((item) => item.id === accountId)
      : state.accounts.find((item) => item.currency === "TJS" && item.type === "cash") ?? state.accounts.find((item) => item.currency === "TJS");
    if (!account) return fail("Нет счёта в TJS для зачисления квартплаты");
    if (account.currency !== "TJS") return fail(`Счёт «${account.name}» не в TJS`);
    patch((draft) => {
      const current = draft.housingCharges.find((item) => item.id === chargeId);
      if (!current) return;
      current.paid = round2(add2(current.paid, amount));
      const target = draft.accounts.find((item) => item.id === account.id);
      if (!target) return;
      target.balance = add2(target.balance, amount);
      const unit = draft.units.find((item) => item.id === current.unitId);
      const rate = rateOn(draft);
      draft.cashTx.unshift({
        id: `cash-house-${chargeId}-${draft.cashTx.length + 1}`,
        number: nextCashNumber(draft),
        txDate: draft.today,
        type: "income",
        accountId: target.id,
        counterAccountId: null,
        projectId: unit?.projectId ?? null,
        categoryId: "cat-other-in",
        contractId: null,
        counterpartyId: null,
        currency: "TJS",
        amount,
        exchangeRate: rate,
        amountUsd: round2(amount / rate),
        amountTjs: amount,
        balanceAfter: target.balance,
        purpose: `Квартплата: ${unitPlace(draft, current.unitId)} за ${periodLabel(current.period)}`,
        status: "posted",
        liquidationReason: null,
        liquidatedBy: null,
        // The cash leg points back at its charge so liquidation can reverse the paid amount.
        paymentId: housingOrderLink(chargeId),
      });
    });
    return ok;
  },
  addHousingRequest: async (input) => {
    if (!input.text.trim()) return fail("Опишите заявку");
    const digits = phoneDigits(input.phone).length;
    if (digits < 9 || digits > 15) return fail("Телефон — от 9 до 15 цифр");
    patch((draft) => {
      const client = draft.clients.find((item) => item.id === `cl-${input.unitId}`);
      draft.housingRequests.unshift({
        id: `hr-${draft.housingRequests.length + 5}`,
        unitId: input.unitId,
        at: `${draft.today}T12:00:00`,
        author: client?.fullName ?? "Собственник",
        phone: input.phone,
        text: input.text.trim(),
        status: "open",
      });
    });
    return ok;
  },
  closeHousingRequest: async (id) => {
    if (!state.housingRequests.some((row) => row.id === id)) return fail("Заявка не найдена");
    patch((draft) => {
      const row = draft.housingRequests.find((item) => item.id === id);
      if (row) row.status = "done";
    });
    return ok;
  },
  loginPortal: async (phone) => {
    const needle = phoneDigits(phone);
    if (needle.length < 9) return fail("Номер не найден среди покупателей");
    const matches = state.clients.filter((client) => phoneDigits(client.phone) === needle);
    if (matches.length === 0) return fail("Номер не найден среди покупателей");
    if (matches.length > 1) return fail("Номер-дубль. Вход закрыт, пока офис не разведёт карточки.");
    const client = matches[0];
    if (!client.portalActive) return fail("Кабинет для этого номера ещё не открыт");
    patch((draft) => {
      draft.portalClientId = client.id;
      const session = draft.portalSessions.find((item) => item.clientId === client.id);
      if (session) session.lastSeen = `${draft.today}T12:30:00`;
      else draft.portalSessions.unshift({ clientId: client.id, lastSeen: `${draft.today}T12:30:00`, devices: 1 });
    });
    return ok;
  },
  logoutPortal: () => patch((draft) => {
    draft.portalClientId = null;
  }),
  closePortalSession: async (clientId) => {
    if (!state.clients.some((item) => item.id === clientId)) return fail("Покупатель не найден");
    patch((draft) => {
      const client = draft.clients.find((item) => item.id === clientId);
      if (client) client.portalActive = false;
      draft.portalSessions = draft.portalSessions.filter((item) => item.clientId !== clientId);
      if (draft.portalClientId === clientId) draft.portalClientId = null;
    });
    return ok;
  },
  issuePortalAccess: async (clientId) => {
    if (!state.clients.some((item) => item.id === clientId)) return { ok: false, reason: "Покупатель не найден" };
    patch((draft) => {
      const client = draft.clients.find((item) => item.id === clientId);
      if (client) client.portalActive = true;
      draft.portalSessions = draft.portalSessions.filter((item) => item.clientId !== clientId);
      if (draft.portalClientId === clientId) draft.portalClientId = null;
    });
    // The demo sandbox still signs in by phone; a live tenant gets a one-off code from the API.
    return { ok: true, code: null };
  },
  addProject: async (input) => {
    if (!input.name.trim()) return fail("Нужно название ЖК");
    patch((draft) => {
      draft.projects.push({ id: `prj-${draft.projects.length + 1}`, name: input.name.trim(), address: input.address.trim(), status: "active" });
    });
    return ok;
  },
  addBlock: async (input) => {
    if (!input.name.trim()) return fail("Нужно название блока");
    if (!(input.floors > 0) || !(input.entrances > 0)) return fail("Этажей и подъездов должно быть больше нуля");
    if (!state.projects.some((row) => row.id === input.projectId)) return fail("ЖК не найден");
    patch((draft) => {
      draft.blocks.push({
        id: `blk-${draft.blocks.length + 1}`,
        projectId: input.projectId,
        name: input.name.trim(),
        floors: input.floors,
        entrances: input.entrances,
        constructionStatus: "building",
        plannedCompletion: "2027-12-31",
        commissionedAt: null,
        showProgressToBuyers: false,
        readinessPct: 0,
        delayDays: 0,
        currentStage: "Проектирование",
        foremanId: "emp-for",
        lastVerifiedAt: null,
        plannedBudgetTjs: 0,
        facadeImageUrl: null,
      });
    });
    return ok;
  },
  addUnit: async (input) => {
    const block = state.blocks.find((item) => item.id === input.blockId);
    if (!block) return fail("Блок не найден");
    const number = input.unitNumber.trim();
    if (!number) return fail("Нужен номер помещения");
    if (!(input.areaSqm > 0)) return fail("Площадь должна быть больше нуля");
    if (state.units.some((unit) => unit.blockId === block.id && unit.unitNumber === number)) return fail("Помещение с таким номером уже есть в блоке");
    patch((draft) => {
      draft.units.push({
        id: `unt-${input.blockId}-${number}-${draft.units.length}`,
        blockId: input.blockId,
        projectId: block.projectId,
        entrance: input.entrance,
        floor: input.floor,
        unitNumber: number,
        category: input.category,
        rooms: input.rooms,
        areaSqm: input.areaSqm,
        pricePerSqm: input.pricePerSqm,
        currency: input.currency,
        status: "available",
      });
    });
    return ok;
  },
  addEmployee: async (input) => {
    if (!input.fullName.trim()) return fail("Нужны ФИО сотрудника");
    patch((draft) => {
      const id = `emp-${draft.employees.length + 1}`;
      draft.employees.push({ id, fullName: input.fullName.trim(), position: input.position, department: input.department, phone: input.phone, salaryTjs: input.salaryTjs, salesPercent: 0, status: "active" });
    });
    return ok;
  },
  addCounterparty: async (input) => {
    if (!input.name.trim()) return fail("Нужно название контрагента");
    patch((draft) => {
      draft.counterparties.push({ id: `cp-${draft.counterparties.length + 1}`, ...input, name: input.name.trim() });
    });
    return ok;
  },
  updateCounterparty: async (id, input) => {
    if (!input.name.trim()) return fail("Нужно название контрагента");
    if (!state.counterparties.some((row) => row.id === id)) return fail("Контрагент не найден");
    patch((draft) => {
      const row = draft.counterparties.find((item) => item.id === id);
      if (!row) return;
      row.name = input.name.trim();
      row.inn = input.inn;
      row.contact = input.contact;
      row.phone = input.phone;
      row.specialty = input.specialty;
    });
    return ok;
  },
  deleteCounterparty: async (id) => {
    if (!state.counterparties.some((row) => row.id === id)) return fail("Контрагент не найден");
    if (state.invoices.some((row) => row.counterpartyId === id) || state.cashTx.some((row) => row.counterpartyId === id)) {
      return fail("У контрагента есть накладные или платежи: удаление запрещено, история сохраняется");
    }
    patch((draft) => {
      draft.counterparties = draft.counterparties.filter((row) => row.id !== id);
    });
    return ok;
  },
  addAccount: async (input) => {
    if (!input.name.trim()) return fail("Нужно название счёта");
    patch((draft) => {
      draft.accounts.push({ id: `acc-${draft.accounts.length + 1}`, name: input.name.trim(), type: input.type, currency: input.currency, balance: 0, cashierIds: [] });
    });
    return ok;
  },
  addCategory: async (input) => {
    if (!input.name.trim()) return fail("Нужно название статьи");
    patch((draft) => {
      draft.categories.push({ id: `cat-${draft.categories.length + 1}`, kind: input.kind, name: input.name.trim(), parentId: null });
    });
    return ok;
  },
  addSmsTemplate: async (input) => {
    if (!input.name.trim() || !input.body.trim()) return fail("Нужны название и текст шаблона");
    patch((draft) => {
      draft.smsTemplates.push({ id: `sms-${draft.smsTemplates.length + 1}`, ...input, name: input.name.trim(), body: input.body.trim() });
    });
    return ok;
  },
  addAsset: async (input) => {
    if (!input.name.trim()) return fail("Нужно название имущества");
    patch((draft) => {
      draft.assets.push({ id: `as-${draft.assets.length + 10}`, ...input, name: input.name.trim() });
    });
    return ok;
  },
  setPlannedBudget: async (blockId, plannedBudgetTjs) => {
    if (plannedBudgetTjs < 0) return fail("Бюджет не может быть отрицательным");
    if (!state.blocks.some((row) => row.id === blockId)) return fail("Блок не найден");
    patch((draft) => {
      const block = draft.blocks.find((row) => row.id === blockId);
      if (block) block.plannedBudgetTjs = round2(plannedBudgetTjs);
    });
    return ok;
  },
  setFacadeImage: async (blockId, dataUrl) => {
    if (dataUrl && dataUrl.length > 3_000_000) return fail("Файл больше 3 МБ. Попробуйте другой рендер.");
    if (!state.blocks.some((row) => row.id === blockId)) return fail("Блок не найден");
    patch((draft) => {
      const block = draft.blocks.find((row) => row.id === blockId);
      if (block) block.facadeImageUrl = dataUrl;
    });
    return ok;
  },
  setFacadeFit: async (blockId, fit) => {
    const block = state.blocks.find((row) => row.id === blockId);
    if (!block) return fail("Блок не найден");
    if (!block.facadeImageUrl) return fail("Сначала загрузите рендер фасада");
    const top = Math.max(0, Math.min(0.45, Number.isFinite(fit.top) ? fit.top : 0));
    const bottom = Math.max(0, Math.min(0.45, Number.isFinite(fit.bottom) ? fit.bottom : 0));
    if (top + bottom > 0.8) return fail("Оставьте видимой хотя бы пятую часть кадра");
    const base = block.facadeImageUrl.split("?")[0];
    const next = top < 0.0005 && bottom < 0.0005 ? base : `${base}?fit=${top.toFixed(4)},${bottom.toFixed(4)}`;
    patch((draft) => {
      const target = draft.blocks.find((row) => row.id === blockId);
      if (target) target.facadeImageUrl = next;
    });
    return ok;
  },
  importUnits: async (input) => {
    const block = state.blocks.find((row) => row.id === input.blockId);
    if (!block) return { ok: false as const, reason: "Блок не найден" };
    let added = 0;
    let skipped = 0;
    patch((draft) => {
      const target = draft.blocks.find((row) => row.id === input.blockId);
      if (!target) return;
      for (const row of input.rows) {
        const number = row.unitNumber.trim();
        if (!number || row.areaSqm <= 0) {
          skipped += 1;
          continue;
        }
        const exists = draft.units.some((unit) => unit.blockId === target.id && unit.unitNumber === number);
        if (exists) {
          skipped += 1;
          continue;
        }
        draft.units.push({
          id: `unt-${target.id}-${number}-${draft.units.length}`,
          blockId: target.id,
          projectId: target.projectId,
          entrance: row.entrance,
          floor: row.floor,
          unitNumber: number,
          category: row.category,
          rooms: row.rooms,
          areaSqm: row.areaSqm,
          pricePerSqm: row.pricePerSqm,
          currency: row.currency,
          status: "available",
        });
        added += 1;
      }
    });
    return { ok: true as const, added, skipped };
  },
  addUser: async (input) => {
    const email = input.email.trim().toLowerCase();
    if (!input.fullName.trim() || !email.includes("@")) return fail("Нужны ФИО и почта");
    if (input.password.length < MIN_PASSWORD) return fail(`Пароль должен быть не короче ${MIN_PASSWORD} символов`);
    if (state.users.some((user) => user.email.toLowerCase() === email)) return fail("Такая почта уже есть");
    patch((draft) => {
      const employeeId = `emp-${draft.employees.length + 1}`;
      draft.employees.push({
        id: employeeId,
        fullName: input.fullName.trim(),
        position: input.position.trim() || "Сотрудник",
        department: "Офис",
        phone: input.phone.trim(),
        salaryTjs: 0,
        salesPercent: 0,
        status: "active",
      });
      draft.users.push({
        id: `usr-${draft.users.length + 1}`,
        employeeId,
        email,
        phone: input.phone.trim(),
        role: input.role,
        active: true,
        demoPassword: input.password,
      });
    });
    return ok;
  },
  login: async (email, password) => {
    // One message for both failures: a login form must not reveal which addresses exist.
    const user = state.users.find((item) => item.active && item.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || password !== (user.demoPassword ?? DEMO_PASSWORD)) return fail("Неверная почта или пароль");
    patch((draft) => {
      draft.sessionUserId = user.id;
      draft.role = user.role;
    });
    return ok;
  },
  signIn: (profile) => patch((draft) => {
    const email = profile.email.trim().toLowerCase();
    const existing = draft.users.find((item) => item.email.toLowerCase() === email);
    if (existing) {
      draft.sessionUserId = existing.id;
      draft.role = profile.role;
      return;
    }
    const employeeId = `emp-api-${profile.id}`;
    if (!draft.employees.some((item) => item.id === employeeId)) {
      draft.employees.push({ id: employeeId, fullName: profile.name, position: "Сотрудник", department: "Офис", phone: "", salaryTjs: 0, salesPercent: 0, status: "active" });
    }
    draft.users.push({ id: profile.id || `usr-api-${email}`, employeeId, email, phone: "", role: profile.role, active: true });
    draft.sessionUserId = profile.id || `usr-api-${email}`;
    draft.role = profile.role;
  }),
  changePassword: async (current, next) => {
    const user = state.users.find((item) => item.id === state.sessionUserId);
    if (!user) return fail("Нет активной сессии");
    if (current !== (user.demoPassword ?? DEMO_PASSWORD)) return fail("Текущий пароль неверный");
    if (next.length < MIN_PASSWORD) return fail(`Пароль должен быть не короче ${MIN_PASSWORD} символов`);
    patch((draft) => {
      const row = draft.users.find((item) => item.id === user.id);
      if (row) row.demoPassword = next;
    });
    return ok;
  },
  logout: () => patch((draft) => {
    draft.sessionUserId = null;
  }),
  updateConstruction: async (id, progressPct) => {
    if (!state.construction.some((item) => item.id === id)) return fail("Этап не найден");
    patch((draft) => {
      const row = draft.construction.find((item) => item.id === id);
      if (!row) return;
      row.progressPct = Math.max(0, Math.min(100, progressPct));
      syncBlockFromWorks(draft, row.blockId);
    });
    return ok;
  },

  addWork: async (input) => {
    const block = state.blocks.find((item) => item.id === input.blockId);
    if (!block) return fail("Блок не найден");
    const title = input.stageName.trim();
    if (!title) return fail("Напишите, что за работа.");
    if (title.length > 120) return fail("Название — до 120 знаков.");
    if (!dateOk(input.plannedStart) || !dateOk(input.plannedEnd)) return fail("Некорректная дата.");
    if (input.plannedEnd < input.plannedStart) return fail("Окончание раньше начала.");
    const cost = input.costTjs ?? null;
    if (cost !== null && !(cost >= 0)) return fail("Стоимость — от 0.");
    if (input.afterId && !state.construction.some((item) => item.id === input.afterId)) return fail("Работа-предшественник не найдена");
    patch((draft) => {
      const id = `work-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4).toString(36)}`;
      draft.construction.push({
        id,
        blockId: input.blockId,
        stageName: title,
        plannedStart: input.plannedStart,
        plannedEnd: input.plannedEnd,
        progressPct: 0,
        delayDays: 0,
        responsibleId: input.responsibleId ?? draft.users.find((item) => item.role === draft.role)?.employeeId ?? "",
        factStart: null,
        factEnd: null,
        afterId: input.afterId ?? null,
        offsetDays: input.offsetDays ?? 0,
        note: input.note?.trim() ? input.note.trim() : null,
        costTjs: cost,
      });
      syncBlockFromWorks(draft, input.blockId);
    });
    return ok;
  },

  updateWork: async (id, input) => {
    const row = state.construction.find((item) => item.id === id);
    if (!row) return fail("Работа не найдена");
    if (input.stageName !== undefined) {
      const title = input.stageName.trim();
      if (!title) return fail("Напишите, что за работа.");
      if (title.length > 120) return fail("Название — до 120 знаков.");
    }
    for (const field of ["plannedStart", "plannedEnd", "factStart", "factEnd"] as const) {
      const value = input[field];
      if (value !== undefined && value !== null && !dateOk(value)) return fail("Некорректная дата.");
    }
    if (input.plannedStart !== undefined && input.plannedEnd !== undefined && input.plannedEnd < input.plannedStart) {
      return fail("Окончание раньше начала.");
    }
    if (input.progressPct !== undefined && (input.progressPct < 0 || input.progressPct > 100)) return fail("От 0 до 100.");
    const note = input.note;
    if (note !== undefined && note !== null && note.length > 500) return fail("Заметка — до 500 знаков.");
    if (input.afterId !== undefined && input.afterId && input.afterId !== id && !state.construction.some((item) => item.id === input.afterId)) {
      return fail("Работа-предшественник не найдена");
    }
    patch((draft) => {
      const target = draft.construction.find((item) => item.id === id);
      if (!target) return;
      if (input.stageName !== undefined) target.stageName = input.stageName.trim();
      if (input.plannedStart !== undefined) target.plannedStart = input.plannedStart;
      if (input.plannedEnd !== undefined) target.plannedEnd = input.plannedEnd;
      if (input.factStart !== undefined) target.factStart = input.factStart;
      if (input.factEnd !== undefined) target.factEnd = input.factEnd;
      if (input.progressPct !== undefined) target.progressPct = Math.max(0, Math.min(100, input.progressPct));
      if (input.note !== undefined) target.note = input.note?.trim() ? input.note.trim() : null;
      if (input.costTjs !== undefined) target.costTjs = input.costTjs;
      if (input.afterId !== undefined) target.afterId = target.afterId === input.afterId ? target.afterId : input.afterId;
      if (input.offsetDays !== undefined) target.offsetDays = Math.max(-365, Math.min(365, Math.trunc(input.offsetDays)));
      if (input.responsibleId !== undefined) target.responsibleId = input.responsibleId;
      if (target.factEnd && target.plannedEnd < target.factEnd) target.delayDays = Math.max(0, daysBetween(target.plannedEnd, target.factEnd));
      syncBlockFromWorks(draft, target.blockId);
    });
    return ok;
  },

  deleteWork: async (id) => {
    const row = state.construction.find((item) => item.id === id);
    if (!row) return fail("Работа не найдена");
    patch((draft) => {
      draft.construction = draft.construction.filter((item) => item.id !== id);
      for (const other of draft.construction) {
        if (other.afterId === id) other.afterId = null;
      }
      syncBlockFromWorks(draft, row.blockId);
    });
    return ok;
  },

  moveWork: async (id, deltaDays) => {
    if (!Number.isFinite(deltaDays) || deltaDays === 0) return ok;
    const row = state.construction.find((item) => item.id === id);
    if (!row) return fail("Работа не найдена");
    const shift = Math.round(deltaDays);
    patch((draft) => {
      const target = draft.construction.find((item) => item.id === id);
      if (!target) return;
      const seeded = target.delayDays;
      const plannedStart = shiftDays(target.plannedStart, shift);
      const plannedEnd = shiftDays(target.plannedEnd, shift);
      target.delayDays = target.factEnd
        ? Math.max(seeded, 0, daysBetween(plannedEnd, target.factEnd))
        : target.factStart
          ? Math.max(seeded, 0, daysBetween(plannedEnd, draft.today))
          : Math.max(seeded, 0);
      target.plannedStart = plannedStart;
      target.plannedEnd = plannedEnd;
      syncBlockFromWorks(draft, target.blockId);
    });
    return ok;
  },

  setBlockForeman: async (blockId, employeeId) => {
    if (!state.blocks.some((row) => row.id === blockId)) return fail("Блок не найден");
    if (employeeId && !state.employees.some((row) => row.id === employeeId)) return fail("Сотрудник не найден");
    patch((draft) => {
      const block = draft.blocks.find((row) => row.id === blockId);
      if (block) block.foremanId = employeeId ?? "";
    });
    return ok;
  },

  addTypicalSchedule: async (blockId) => {
    if (!state.blocks.some((row) => row.id === blockId)) return fail("Блок не найден");
    if (state.construction.some((row) => row.blockId === blockId)) return fail("У блока уже есть работы");
    patch((draft) => {
      const steps: { name: string; days: number; offset?: number; cost: number }[] = [
        { name: "Проектирование", days: 30, cost: 70_000 },
        { name: "Котлован", days: 45, cost: 95_000 },
        { name: "Фундамент", days: 90, cost: 160_000 },
        { name: "Каркас", days: 150, cost: 380_000 },
        { name: "Кладка", days: 90, cost: 210_000 },
        { name: "Кровля", days: 60, offset: -30, cost: 120_000 },
        { name: "Фасад", days: 60, cost: 150_000 },
        { name: "Инженерные сети", days: 120, offset: 15, cost: 110_000 },
        { name: "Сдача", days: 50, cost: 30_000 },
      ];
      const block = draft.blocks.find((row) => row.id === blockId);
      const responsible = block?.foremanId || draft.users.find((item) => item.role === draft.role)?.employeeId || "";
      let prevId: string | null = null;
      let prevEnd = draft.today;
      for (const step of steps) {
        const id = `work-typ-${Math.random().toString(36).slice(2, 9)}`;
        const start = shiftDays(prevEnd, step.offset ?? 0);
        const end = shiftDays(start, step.days);
        draft.construction.push({
          id,
          blockId,
          stageName: step.name,
          plannedStart: start,
          plannedEnd: end,
          progressPct: 0,
          delayDays: 0,
          responsibleId: responsible,
          factStart: null,
          factEnd: null,
          afterId: prevId,
          offsetDays: step.offset ?? 0,
          note: null,
          costTjs: step.cost,
        });
        prevId = id;
        prevEnd = end;
      }
      syncBlockFromWorks(draft, blockId);
      notify(draft, { author: actorName(), title: "Типовой график добавлен", body: `${block?.name ?? "Блок"}: девять работ по типовому набору`, href: "/crm/schedule", critical: false, rule: false });
    });
    return ok;
  },
};

export function monthLabel(period: string) {
  return monthKey(period);
}
