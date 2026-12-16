export const TODAY = "2026-10-15";

export type Currency = "USD" | "TJS";
export type UnitStatus = "available" | "reserved" | "installment" | "sold";
export type UnitCategory = "apartment" | "penthouse" | "commercial" | "parking" | "storage";
export type ConstructionStatus = "building" | "commissioned";
export type LeadStage = "new" | "progress" | "showing" | "reserve" | "contract" | "lost";
export type LeadSource = "instagram" | "facebook" | "site" | "call" | "banner";
export type ContractStatus = "active" | "completed" | "terminated";
export type PaymentType = "down" | "installment" | "full" | "reserve";
export type DocStatus = "posted" | "liquidated";
export type CashType = "income" | "expense" | "exchange" | "transfer";
export type AccountType = "cash" | "safe" | "bank" | "acquiring";
export type Role =
  | "director"
  | "accountant"
  | "cashier"
  | "sales_head"
  | "sales_manager"
  | "supply"
  | "storekeeper"
  | "foreman"
  | "housing";

export type TaskBucket = "overdue" | "today" | "tomorrow" | "week" | "next_week" | "later";
export type TaskCategory = "schedule" | "reminder" | "housing" | "installment_call";
export type RequisitionType = "writeoff" | "transfer" | "purchase";
export type RequisitionStatus = "open" | "issued" | "cancelled";
export type InvoiceSettlement = "debt" | "paid";
export type RuleEvent =
  | "payment_liquidated"
  | "cash_order_liquidated"
  | "large_expense"
  | "large_income"
  | "installment_overdue";

export interface Tenant {
  id: string;
  name: string;
  inn: string;
  city: string;
  baseCurrency: "TJS";
  secondaryCurrency: "USD";
  tariffPerUnit: number;
  minAnnualFee: number;
  status: "active";
}

export interface Project {
  id: string;
  name: string;
  address: string;
  status: "active" | "archive";
}

export interface Block {
  id: string;
  projectId: string;
  name: string;
  floors: number;
  entrances: number;
  constructionStatus: ConstructionStatus;
  plannedCompletion: string;
  commissionedAt: string | null;
  showProgressToBuyers: boolean;
  readinessPct: number;
  delayDays: number;
  currentStage: string;
  foremanId: string;
  lastVerifiedAt: string | null;
  plannedBudgetTjs: number;
  facadeImageUrl: string | null;
}

export interface Unit {
  id: string;
  blockId: string;
  projectId: string;
  entrance: number;
  floor: number;
  unitNumber: string;
  category: UnitCategory;
  rooms: number;
  areaSqm: number;
  pricePerSqm: number;
  currency: Currency;
  status: UnitStatus;
  /** Set only while the unit is reserved: the client it is held for and the last day of the booking. */
  reservedClientId?: string | null;
  reservedUntil?: string | null;
}

export interface Employee {
  id: string;
  fullName: string;
  position: string;
  department: string;
  phone: string;
  salaryTjs: number;
  salesPercent: number;
  status: "active" | "dismissed";
}

export interface AppUser {
  id: string;
  employeeId: string;
  email: string;
  phone: string;
  role: Role;
  active: boolean;
}

export interface Client {
  id: string;
  fullName: string;
  phone: string;
  birthDate: string;
  passportSeries: string;
  passportIssuedBy: string;
  passportIssuedAt: string;
  inn: string;
  address: string;
  note: string;
  portalActive: boolean;
}

export interface LeadNote {
  at: string;
  author: string;
  text: string;
}

export interface Lead {
  id: string;
  stage: LeadStage;
  clientName: string;
  phone: string;
  source: LeadSource;
  projectId: string;
  roomsLabel: string;
  budget: number;
  budgetCurrency: Currency;
  managerId: string;
  nextFollowupAt: string | null;
  notes: LeadNote[];
  waiting: boolean;
}

export interface Contract {
  id: string;
  number: string;
  unitId: string;
  clientId: string;
  managerId: string;
  signedDate: string;
  currency: Currency;
  exchangeRate: number;
  totalAmount: number;
  downPayment: number;
  status: ContractStatus;
  /** Переоформление: the contract whose paid money was carried over into this one. */
  reissuedFromId?: string | null;
  /** Set on a contract closed by переоформление (status "terminated"): the contract that replaced it. */
  reissuedToId?: string | null;
}

export interface ScheduleItem {
  id: string;
  contractId: string;
  installmentNumber: number;
  dueDate: string;
  plannedAmount: number;
  paidAmount: number;
}

export interface ClientPayment {
  id: string;
  contractId: string | null;
  unitId: string;
  clientId: string;
  paidAt: string;
  paymentType: PaymentType;
  currency: Currency;
  amount: number;
  exchangeRate: number;
  amountUsd: number;
  amountTjs: number;
  purpose: string;
  status: DocStatus;
  liquidationReason: string | null;
  liquidatedBy: string | null;
  liquidatedAt: string | null;
  cashTxId: string | null;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  balance: number;
  cashierIds: string[];
}

export interface CashCategory {
  id: string;
  kind: "income" | "expense";
  name: string;
  parentId: string | null;
}

export interface Counterparty {
  id: string;
  name: string;
  inn: string;
  contact: string;
  phone: string;
  specialty: string;
}

export interface CashTransaction {
  id: string;
  number: string;
  txDate: string;
  type: CashType;
  accountId: string;
  counterAccountId: string | null;
  projectId: string | null;
  categoryId: string | null;
  contractId: string | null;
  counterpartyId: string | null;
  currency: Currency;
  amount: number;
  exchangeRate: number;
  amountUsd: number;
  amountTjs: number;
  balanceAfter: number;
  /** Остаток второго счёта после операции — только у перевода/обмена и только из живого API. */
  counterBalanceAfter?: number | null;
  purpose: string;
  status: DocStatus;
  liquidationReason: string | null;
  liquidatedBy: string | null;
  paymentId: string | null;
}

export interface ExchangeRate {
  id: string;
  effectiveFrom: string;
  buyUsdToTjs: number;
  sellTjsToUsd: number;
  createdBy: string;
}

export interface Stock {
  id: string;
  projectId: string;
  material: string;
  unit: string;
  quantity: number;
  avgPriceUsd: number;
  avgPriceTjs: number;
}

export interface InvoiceLine {
  material: string;
  unit: string;
  quantity: number;
  price: number;
  currency: Currency;
}

export interface SupplierInvoice {
  id: string;
  number: string;
  date: string;
  projectId: string;
  supplierDoc: string;
  counterpartyId: string;
  settlement: InvoiceSettlement;
  currency: Currency;
  amount: number;
  exchangeRate: number;
  amountUsd: number;
  amountTjs: number;
  note: string;
  status: DocStatus;
  lines: InvoiceLine[];
  liquidationReason: string | null;
}

export interface RequisitionLine {
  material: string;
  unit: string;
  quantity: number;
}

export interface Requisition {
  id: string;
  number: string;
  date: string;
  type: RequisitionType;
  fromProjectId: string;
  toLabel: string;
  amountUsd: number;
  amountTjs: number;
  createdBy: string;
  issuedBy: string | null;
  status: RequisitionStatus;
  lines: RequisitionLine[];
}

export interface WorkTask {
  id: string;
  title: string;
  category: TaskCategory;
  bucket: TaskBucket;
  dueDate: string;
  done: boolean;
  projectId: string | null;
  blockId: string | null;
  phone: string | null;
  assigneeId: string;
  mine: boolean;
}

export interface AppNotification {
  id: string;
  at: string;
  author: string;
  title: string;
  body: string;
  href: string;
  critical: boolean;
  rule: boolean;
  read: boolean;
}

export interface ConstructionTask {
  id: string;
  blockId: string;
  stageName: string;
  plannedStart: string;
  plannedEnd: string;
  progressPct: number;
  delayDays: number;
  responsibleId: string;
  /** Null until the crew actually started; the fact bar lives under the plan bar on the chart. */
  factStart: string | null;
  factEnd: string | null;
  /** The work this one waits for: its planned end plus offsetDays drives the planned start. */
  afterId: string | null;
  /** Negative values mean overlap: start before the upstream work finishes. */
  offsetDays: number;
  note: string | null;
  costTjs: number | null;
}

export interface Asset {
  id: string;
  name: string;
  inventoryNo: string;
  molId: string;
  location: string;
  projectId: string | null;
  bookValueTjs: number;
  depreciationTjs: number;
}

export interface PayrollRow {
  id: string;
  employeeId: string;
  period: string;
  baseSalary: number;
  bonus: number;
  advance: number;
  deduction: number;
  paid: boolean;
  /** Live CRM only: the API sends the name and current salary, since a payroll role may not read the staff list. */
  employeeName?: string | null;
  employeeSalaryTjs?: number | null;
}

export interface HousingCharge {
  id: string;
  unitId: string;
  period: string;
  areaSqm: number;
  tariffPerSqm: number;
  charged: number;
  paid: number;
}

export interface HousingRequest {
  id: string;
  unitId: string;
  at: string;
  author: string;
  phone: string;
  text: string;
  status: "open" | "done";
}

/** Live CRM only: the owner of a billed unit, sent with the utilities since the housing role cannot read contracts. */
export interface HousingOwner {
  unitId: string;
  name: string;
  phone: string;
}

export interface AlertRule {
  id: string;
  eventType: RuleEvent;
  thresholdUsd: number | null;
  notifyInApp: boolean;
  notifyWhatsapp: boolean;
  notifyTelegram: boolean;
  active: boolean;
}

export interface SmsTemplate {
  id: string;
  name: string;
  channel: "sms" | "whatsapp";
  body: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  reason: string | null;
}

export interface PortalSession {
  clientId: string;
  lastSeen: string;
  devices: number;
}

export interface AppState {
  today: string;
  role: Role;
  sessionUserId: string | null;
  portalClientId: string | null;
  tenant: Tenant;
  modules: Record<string, boolean>;
  projects: Project[];
  blocks: Block[];
  units: Unit[];
  employees: Employee[];
  users: AppUser[];
  clients: Client[];
  leads: Lead[];
  contracts: Contract[];
  scheduleItems: ScheduleItem[];
  payments: ClientPayment[];
  accounts: Account[];
  categories: CashCategory[];
  counterparties: Counterparty[];
  cashTx: CashTransaction[];
  rates: ExchangeRate[];
  stocks: Stock[];
  invoices: SupplierInvoice[];
  requisitions: Requisition[];
  tasks: WorkTask[];
  notifications: AppNotification[];
  construction: ConstructionTask[];
  assets: Asset[];
  payroll: PayrollRow[];
  housingCharges: HousingCharge[];
  housingRequests: HousingRequest[];
  housingOwners?: HousingOwner[];
  rules: AlertRule[];
  smsTemplates: SmsTemplate[];
  audit: AuditEntry[];
  portalSessions: PortalSession[];
}
