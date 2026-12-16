import type { ConstructionTask, Currency, AppState, LeadStage, PaymentType, Role, RuleEvent } from "./types";

export const MIN_PASSWORD = 8;

/** Result of a write: applied, or refused with a reason the UI must show instead of pretending it worked. */
export type ActionResult = { ok: true } | { ok: false; reason: string };
export type PortalAccessResult = { ok: true; code: string | null } | { ok: false; reason: string };
export type ContractResult = { ok: true; id: string } | { ok: false; reason: string };
export type ImportResult = { ok: true; added: number; skipped: number } | { ok: false; reason: string };

/** Every write the screens can make. The CRM implements it over the API (frontend/src/lib/api-sync.ts). */
export interface AppStore {
  getState: () => AppState;
  markNotificationRead: (id: string) => Promise<ActionResult>;
  markAllRead: () => Promise<ActionResult>;
  clearReadNotifications: () => Promise<ActionResult>;
  toggleTask: (id: string) => Promise<ActionResult>;
  addTask: (input: { title: string; category: AppState["tasks"][number]["category"]; bucket: AppState["tasks"][number]["bucket"]; projectId?: string; phone?: string; assigneeId?: string }) => Promise<ActionResult>;
  assignTask: (id: string, assigneeId: string) => Promise<ActionResult>;
  editTask: (id: string, input: Partial<{ title: string; category: AppState["tasks"][number]["category"]; bucket: AppState["tasks"][number]["bucket"]; projectId: string; phone: string; assigneeId: string }>) => Promise<ActionResult>;
  removeTask: (id: string) => Promise<ActionResult>;
  moveLead: (id: string, stage: LeadStage) => Promise<ActionResult>;
  moveTask: (id: string, bucket: AppState["tasks"][number]["bucket"]) => Promise<ActionResult>;
  addLead: (input: { clientName: string; phone: string; source: AppState["leads"][number]["source"]; projectId: string; roomsLabel: string; budget: number; managerId: string }) => Promise<ActionResult>;
  updateLead: (id: string, input: { clientName: string; phone: string; source: AppState["leads"][number]["source"]; projectId: string; roomsLabel: string; budget: number; managerId: string }) => Promise<ActionResult>;
  deleteLead: (id: string) => Promise<ActionResult>;
  addClient: (input: { fullName: string; phone: string; passportSeries: string; inn: string; address: string; birthDate?: string; passportIssuedBy?: string; passportIssuedAt?: string }) => Promise<ActionResult>;
  updateClient: (id: string, input: { fullName: string; phone: string; passportSeries: string; inn: string; address: string; note: string; birthDate?: string; passportIssuedBy?: string; passportIssuedAt?: string }) => Promise<ActionResult>;
  deleteClient: (id: string) => Promise<ActionResult>;
  terminateContract: (id: string, reason: string) => Promise<ActionResult>;
  /** Holds a free unit for one client until a date; the contract can then be signed from the booking. */
  bookUnit: (unitId: string, input: { clientId: string; until: string }) => Promise<ActionResult>;
  /** Ends a booking: the unit is free again. */
  releaseUnit: (unitId: string) => Promise<ActionResult>;
  createContract: (input: { unitId: string; clientId: string; managerId: string; downPayment: number; installmentCount: number; firstDue: string; accountId?: string }) => Promise<ContractResult>;
  /** Переоформление: the buyer moves to another unit, everything paid so far is credited to the new contract. */
  reissueContract: (id: string, input: { unitId: string; installmentCount: number; firstDue: string; reason: string }) => Promise<ContractResult>;
  postPayment: (input: { contractId: string; amount: number; paidAt: string; paymentType: PaymentType; purpose: string; accountId?: string }) => Promise<ActionResult>;
  liquidatePayment: (id: string, reason: string) => Promise<ActionResult>;
  postCash: (input: { type: "income" | "expense" | "exchange" | "transfer"; accountId: string; counterAccountId?: string; projectId?: string; categoryId?: string; counterpartyId?: string; amount: number; currency: Currency; purpose: string; txDate: string }) => Promise<ActionResult>;
  liquidateCash: (id: string, reason: string) => Promise<ActionResult>;
  addRequisition: (input: { type: AppState["requisitions"][number]["type"]; fromProjectId: string; toLabel: string; material: string; unit: string; quantity: number }) => Promise<ActionResult>;
  updateRequisition: (id: string, input: { type: AppState["requisitions"][number]["type"]; fromProjectId: string; toLabel: string; material: string; unit: string; quantity: number }) => Promise<ActionResult>;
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
  importUnits: (input: { blockId: string; rows: { entrance: number; floor: number; unitNumber: string; category: AppState["units"][number]["category"]; rooms: number; areaSqm: number; pricePerSqm: number; currency: Currency }[] }) => Promise<ImportResult>;
  addUser: (input: { fullName: string; email: string; phone: string; role: Role; position: string; password?: string }) => Promise<ActionResult>;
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
  closePortalSession: (clientId: string) => Promise<ActionResult>;
  issuePortalAccess: (clientId: string) => Promise<PortalAccessResult>;
  addProject: (input: { name: string; address: string }) => Promise<ActionResult>;
  addBlock: (input: { projectId: string; name: string; floors: number; entrances: number }) => Promise<ActionResult>;
  addUnit: (input: { blockId: string; entrance: number; floor: number; unitNumber: string; category: AppState["units"][number]["category"]; rooms: number; areaSqm: number; pricePerSqm: number; currency: Currency }) => Promise<ActionResult>;
  addEmployee: (input: { fullName: string; position: string; department: string; phone: string; salaryTjs: number }) => Promise<ActionResult>;
  addCounterparty: (input: { name: string; inn: string; contact: string; phone: string; specialty: string }) => Promise<ActionResult>;
  updateCounterparty: (id: string, input: { name: string; inn: string; contact: string; phone: string; specialty: string }) => Promise<ActionResult>;
  deleteCounterparty: (id: string) => Promise<ActionResult>;
  addAccount: (input: { name: string; type: AppState["accounts"][number]["type"]; currency: Currency }) => Promise<ActionResult>;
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
