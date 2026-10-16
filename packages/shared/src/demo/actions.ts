import { bucketDueDate, monthKey } from "../dates";
import { add2, equivalents, mul2, phoneDigits, round2, round3, sub2 } from "../money";
import { buildEqualSchedule } from "../schedule";
import type { Currency, DemoState, LeadStage, PaymentType, Role, RuleEvent } from "../types";
import { createInitialState, rateOn, reallocate } from "./generate";

export interface DemoStore {
  getState: () => DemoState;
  subscribe: (listener: () => void) => () => void;
  reset: () => void;
  setRole: (role: Role) => void;
  markNotificationRead: (id: string) => void;
  markAllRead: () => void;
  toggleTask: (id: string) => void;
  addTask: (input: { title: string; category: DemoState["tasks"][number]["category"]; bucket: DemoState["tasks"][number]["bucket"]; projectId?: string; phone?: string }) => void;
  moveLead: (id: string, stage: LeadStage) => void;
  moveTask: (id: string, bucket: DemoState["tasks"][number]["bucket"]) => void;
  addLead: (input: { clientName: string; phone: string; source: DemoState["leads"][number]["source"]; projectId: string; roomsLabel: string; budget: number; managerId: string }) => void;
  addClient: (input: { fullName: string; phone: string; passportSeries: string; inn: string; address: string }) => { ok: true } | { ok: false; reason: string };
  bookUnit: (unitId: string) => void;
  createContract: (input: { unitId: string; clientId: string; managerId: string; downPayment: number; installmentCount: number; firstDue: string }) => string | null;
  postPayment: (input: { contractId: string; amount: number; paidAt: string; paymentType: PaymentType; purpose: string }) => void;
  liquidatePayment: (id: string, reason: string) => void;
  postCash: (input: { type: "income" | "expense" | "exchange" | "transfer"; accountId: string; counterAccountId?: string; projectId?: string; categoryId?: string; counterpartyId?: string; amount: number; currency: Currency; purpose: string; txDate: string }) => void;
  liquidateCash: (id: string, reason: string) => void;
  addRequisition: (input: { type: DemoState["requisitions"][number]["type"]; fromProjectId: string; toLabel: string; material: string; unit: string; quantity: number }) => void;
  issueRequisition: (id: string) => void;
  postInvoice: (input: { projectId: string; counterpartyId: string; supplierDoc: string; settlement: "debt" | "paid"; currency: Currency; material: string; unit: string; quantity: number; price: number; date: string; lines?: { material: string; unit: string; quantity: number; price: number }[] }) => void;
  cancelRequisition: (id: string) => void;
  addAsset: (input: { name: string; inventoryNo: string; molId: string; location: string; projectId: string | null; bookValueTjs: number; depreciationTjs: number }) => void;
  setPlannedBudget: (blockId: string, plannedBudgetTjs: number) => void;
  setFacadeImage: (blockId: string, dataUrl: string | null) => { ok: true } | { ok: false; reason: string };
  importUnits: (input: { blockId: string; rows: { entrance: number; floor: number; unitNumber: string; category: DemoState["units"][number]["category"]; rooms: number; areaSqm: number; pricePerSqm: number; currency: Currency }[] }) => { added: number; skipped: number };
  addUser: (input: { fullName: string; email: string; phone: string; role: Role; position: string }) => { ok: true } | { ok: false; reason: string };
  login: (email: string) => { ok: true } | { ok: false; reason: string };
  logout: () => void;
  liquidateInvoice: (id: string, reason: string) => void;
  verifyBlock: (blockId: string) => void;
  setShowProgress: (blockId: string, value: boolean) => void;
  toggleModule: (key: string, enabled: boolean) => void;
  toggleRule: (id: string, active: boolean) => void;
  setRuleThreshold: (id: string, thresholdUsd: number) => void;
  addExchangeRate: (buyUsdToTjs: number) => void;
  payPayroll: (rowId: string) => void;
  accrueHousing: (period: string, tariff: number) => void;
  payHousing: (chargeId: string, amount: number) => void;
  addHousingRequest: (input: { unitId: string; text: string; phone: string }) => void;
  closeHousingRequest: (id: string) => void;
  loginPortal: (phone: string) => { ok: true } | { ok: false; reason: string };
  logoutPortal: () => void;
  closePortalSession: (clientId: string) => void;
  addProject: (input: { name: string; address: string }) => void;
  addBlock: (input: { projectId: string; name: string; floors: number; entrances: number }) => void;
  addUnit: (input: { blockId: string; entrance: number; floor: number; unitNumber: string; category: DemoState["units"][number]["category"]; rooms: number; areaSqm: number; pricePerSqm: number; currency: Currency }) => void;
  addEmployee: (input: { fullName: string; position: string; department: string; phone: string; salaryTjs: number }) => void;
  addCounterparty: (input: { name: string; inn: string; contact: string; phone: string; specialty: string }) => void;
  addAccount: (input: { name: string; type: DemoState["accounts"][number]["type"]; currency: Currency }) => void;
  addCategory: (input: { name: string; kind: "income" | "expense" }) => void;
  addSmsTemplate: (input: { name: string; channel: "sms" | "whatsapp"; body: string }) => void;
  updateConstruction: (id: string, progressPct: number) => void;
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
  markNotificationRead: (id) => patch((draft) => {
    const item = draft.notifications.find((row) => row.id === id);
    if (item) item.read = true;
  }),
  markAllRead: () => patch((draft) => {
    for (const item of draft.notifications) item.read = true;
  }),
  toggleTask: (id) => patch((draft) => {
    const task = draft.tasks.find((row) => row.id === id);
    if (task) task.done = !task.done;
  }),
  addTask: (input) => patch((draft) => {
    draft.tasks.unshift({
      id: `tk-${draft.tasks.length + 1}-${input.title.length}`,
      title: input.title,
      category: input.category,
      bucket: input.bucket,
      dueDate: draft.today,
      done: false,
      projectId: input.projectId ?? null,
      blockId: null,
      phone: input.phone ?? null,
      assigneeId: "emp-dir",
      mine: true,
    });
  }),
  moveTask: (id, bucket) => patch((draft) => {
    const task = draft.tasks.find((row) => row.id === id);
    if (!task) return;
    task.bucket = bucket;
    task.dueDate = bucketDueDate(draft.today, bucket);
  }),
  moveLead: (id, stage) => patch((draft) => {
    const lead = draft.leads.find((row) => row.id === id);
    if (lead) lead.stage = stage;
  }),
  addLead: (input) => patch((draft) => {
    draft.leads.unshift({
      id: `ld-${draft.leads.length + 20}`,
      stage: "new",
      clientName: input.clientName,
      phone: input.phone,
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
  }),
  addClient: (input) => {
    const phoneClash = state.clients.some((client) => client.phone === input.phone);
    const passportClash = input.passportSeries && state.clients.some((client) => client.passportSeries === input.passportSeries);
    if (phoneClash || passportClash) return { ok: false as const, reason: "Клиент с таким телефоном или паспортом уже есть" };
    patch((draft) => {
      draft.clients.unshift({
        id: `cl-new-${draft.clients.length}`,
        fullName: input.fullName,
        phone: input.phone,
        birthDate: "1990-01-01",
        passportSeries: input.passportSeries,
        passportIssuedBy: "ОВД Худжанд",
        passportIssuedAt: "2019-01-01",
        inn: input.inn,
        address: input.address,
        note: "",
        portalActive: false,
      });
    });
    return { ok: true as const };
  },
  bookUnit: (unitId) => patch((draft) => {
    const unit = draft.units.find((row) => row.id === unitId);
    if (!unit || unit.status !== "available") return;
    unit.status = "reserved";
  }),
  createContract: (input) => {
    const unit = state.units.find((row) => row.id === input.unitId);
    const client = state.clients.find((row) => row.id === input.clientId);
    if (!unit || !client) return null;
    const id = `ct-new-${unit.id}`;
    patch((draft) => {
      const current = draft.units.find((row) => row.id === input.unitId);
      if (!current) return;
      const total = mul2(current.areaSqm, current.pricePerSqm);
      const rate = rateOn(draft);
      const number = `ВД-2026-${String(draft.contracts.length + 1).padStart(3, "0")}`;
      draft.contracts.unshift({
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
        status: "active",
      });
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
      current.status = "installment";
      if (input.downPayment > 0) {
        const eq = equivalents(input.downPayment, current.currency, rate);
        draft.payments.unshift({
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
        });
        const account = draft.accounts.find((row) => row.currency === current.currency && row.type === "cash");
        if (account) account.balance = add2(account.balance, input.downPayment);
      }
      reallocate(draft);
    });
    return id;
  },
  postPayment: (input) => patch((draft) => {
    const contract = draft.contracts.find((row) => row.id === input.contractId);
    if (!contract || contract.status === "terminated") return;
    const rate = rateOn(draft);
    const eq = equivalents(input.amount, contract.currency, rate);
    const id = `pay-${contract.id}-${draft.payments.length}`;
    draft.payments.unshift({
      id,
      contractId: contract.id,
      unitId: contract.unitId,
      clientId: contract.clientId,
      paidAt: input.paidAt,
      paymentType: input.paymentType,
      currency: contract.currency,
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
    });
    const account = draft.accounts.find((row) => row.currency === contract.currency && row.type === "cash");
    if (account) account.balance = add2(account.balance, input.amount);
    reallocate(draft);
    const paid = draft.payments.filter((row) => row.contractId === contract.id && row.status === "posted").reduce((acc, row) => add2(acc, row.amount), 0);
    if (paid >= contract.totalAmount - 0.001) {
      contract.status = "completed";
      const unit = draft.units.find((row) => row.id === contract.unitId);
      if (unit) unit.status = "sold";
    }
    const incomeRule = ruleOn(draft, "large_income");
    if (incomeRule?.thresholdUsd != null && eq.usd >= incomeRule.thresholdUsd) {
      notify(draft, {
        author: actorName(),
        title: "Крупный приход",
        body: `Платёж ${eq.usd.toFixed(2)} USD выше порога.`,
        href: "/app/income",
        critical: true,
        rule: true,
      });
    }
  }),
  liquidatePayment: (id, reason) => patch((draft) => {
    const payment = draft.payments.find((row) => row.id === id);
    if (!payment || payment.status === "liquidated" || !reason.trim()) return;
    payment.status = "liquidated";
    payment.liquidationReason = reason.trim();
    payment.liquidatedBy = actorName();
    payment.liquidatedAt = `${draft.today}T12:00:00`;
    const account = draft.accounts.find((row) => row.currency === payment.currency && row.type === "cash");
    if (account) account.balance = round2(sub2(account.balance, payment.amount));
    const contract = draft.contracts.find((row) => row.id === payment.contractId);
    if (contract && contract.status === "completed") {
      contract.status = "active";
      const unit = draft.units.find((row) => row.id === contract.unitId);
      if (unit) unit.status = "installment";
    }
    reallocate(draft);
    draft.audit.unshift({
      id: `au-${draft.audit.length + 1}`,
      at: `${draft.today}T12:00:00`,
      actor: actorName(),
      action: "liquidate_payment",
      entity: "payment",
      entityId: id,
      reason: reason.trim(),
    });
    if (ruleOn(draft, "payment_liquidated")) {
      notify(draft, {
        author: actorName(),
        title: "Ликвидирован платёж",
        body: reason.trim(),
        href: "/app/income",
        critical: true,
        rule: true,
      });
    }
  }),
  postCash: (input) => patch((draft) => {
    const rate = rateOn(draft);
    const eq = equivalents(input.amount, input.currency, rate);
    const account = draft.accounts.find((row) => row.id === input.accountId);
    if (!account) return;
    const id = `cash-new-${draft.cashTx.length + 1}`;
    if (input.type === "expense") account.balance = round2(sub2(account.balance, input.amount));
    if (input.type === "income") account.balance = add2(account.balance, input.amount);
    if ((input.type === "transfer" || input.type === "exchange") && input.counterAccountId) {
      const target = draft.accounts.find((row) => row.id === input.counterAccountId);
      account.balance = round2(sub2(account.balance, input.amount));
      if (target) {
        const incoming = input.type === "exchange" ? (input.currency === "USD" ? eq.tjs : eq.usd) : input.amount;
        target.balance = add2(target.balance, incoming);
      }
    }
    draft.cashTx.unshift({
      id,
      number: `КО-${String(draft.cashTx.length + 1).padStart(4, "0")}`,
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
      amountUsd: eq.usd,
      amountTjs: eq.tjs,
      balanceAfter: account.balance,
      purpose: input.purpose,
      status: "posted",
      liquidationReason: null,
      liquidatedBy: null,
      paymentId: null,
    });
    if (input.type === "expense" && ruleOn(draft, "large_expense")?.thresholdUsd != null && eq.usd >= (ruleOn(draft, "large_expense")?.thresholdUsd ?? 0)) {
      notify(draft, { author: actorName(), title: "Крупный расход", body: input.purpose, href: "/app/cashbox", critical: true, rule: true });
    }
    if (input.type === "income" && ruleOn(draft, "large_income")?.thresholdUsd != null && eq.usd >= (ruleOn(draft, "large_income")?.thresholdUsd ?? 0)) {
      notify(draft, { author: actorName(), title: "Крупный приход", body: input.purpose, href: "/app/receipts", critical: true, rule: true });
    }
  }),
  liquidateCash: (id, reason) => patch((draft) => {
    const tx = draft.cashTx.find((row) => row.id === id);
    if (!tx || tx.status === "liquidated" || !reason.trim()) return;
    tx.status = "liquidated";
    tx.liquidationReason = reason.trim();
    tx.liquidatedBy = actorName();
    const account = draft.accounts.find((row) => row.id === tx.accountId);
    if (account) {
      if (tx.type === "income") account.balance = round2(sub2(account.balance, tx.amount));
      if (tx.type === "expense" || tx.type === "transfer" || tx.type === "exchange") account.balance = add2(account.balance, tx.amount);
    }
    if ((tx.type === "transfer" || tx.type === "exchange") && tx.counterAccountId) {
      const target = draft.accounts.find((row) => row.id === tx.counterAccountId);
      if (target) {
        const incoming = tx.type === "exchange" ? (tx.currency === "USD" ? tx.amountTjs : tx.amountUsd) : tx.amount;
        target.balance = round2(sub2(target.balance, incoming));
      }
    }
    draft.audit.unshift({
      id: `au-${draft.audit.length + 1}`,
      at: `${draft.today}T12:00:00`,
      actor: actorName(),
      action: "liquidate_cash",
      entity: "cash",
      entityId: id,
      reason: reason.trim(),
    });
    if (ruleOn(draft, "cash_order_liquidated")) {
      notify(draft, { author: actorName(), title: "Ликвидирован кассовый ордер", body: `${tx.number}: ${reason.trim()}`, href: "/app/cashbox", critical: true, rule: true });
    }
  }),
  addRequisition: (input) => patch((draft) => {
    const stock = draft.stocks.find((row) => row.projectId === input.fromProjectId && row.material === input.material);
    draft.requisitions.unshift({
      id: `req-${draft.requisitions.length + 10}`,
      number: `ЗС-${String(draft.requisitions.length + 20).padStart(3, "0")}`,
      date: draft.today,
      type: input.type,
      fromProjectId: input.fromProjectId,
      toLabel: input.toLabel,
      amountUsd: stock ? mul2(input.quantity, stock.avgPriceUsd) : 0,
      amountTjs: stock ? mul2(input.quantity, stock.avgPriceTjs) : 0,
      createdBy: actorName(),
      issuedBy: null,
      status: "open",
      lines: [{ material: input.material, unit: input.unit, quantity: input.quantity }],
    });
  }),
  issueRequisition: (id) => patch((draft) => {
    const req = draft.requisitions.find((row) => row.id === id);
    if (!req || req.status !== "open") return;
    req.status = "issued";
    req.issuedBy = actorName();
    for (const line of req.lines) {
      const stock = draft.stocks.find((row) => row.projectId === req.fromProjectId && row.material === line.material);
      if (stock) stock.quantity = round3(Math.max(0, stock.quantity - line.quantity));
    }
  }),
  postInvoice: (input) => patch((draft) => {
    const rate = rateOn(draft);
    const sourceLines = input.lines?.length
      ? input.lines
      : [{ material: input.material, unit: input.unit, quantity: input.quantity, price: input.price }];
    const amount = sourceLines.reduce((sum, line) => add2(sum, mul2(line.quantity, line.price)), 0);
    const eq = equivalents(amount, input.currency, rate);
    draft.invoices.unshift({
      id: `inv-${draft.invoices.length + 10}`,
      number: `ПН-${String(draft.invoices.length + 10).padStart(3, "0")}`,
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
      note: "",
      status: "posted",
      liquidationReason: null,
      lines: sourceLines.map((line) => ({ ...line, currency: input.currency })),
    });
    for (const line of sourceLines) {
      const priceUsd = input.currency === "USD" ? line.price : round2(line.price / rate);
      const priceTjs = input.currency === "TJS" ? line.price : mul2(line.price, rate);
      const stock = draft.stocks.find((row) => row.projectId === input.projectId && row.material === line.material);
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
        if (nextQty <= 0) continue;
        stock.avgPriceUsd = round2((stock.quantity * stock.avgPriceUsd + line.quantity * priceUsd) / nextQty);
        stock.avgPriceTjs = round2((stock.quantity * stock.avgPriceTjs + line.quantity * priceTjs) / nextQty);
        stock.quantity = nextQty;
      }
    }
  }),
  liquidateInvoice: (id, reason) => patch((draft) => {
    const invoice = draft.invoices.find((row) => row.id === id);
    if (!invoice || invoice.status === "liquidated" || !reason.trim()) return;
    invoice.status = "liquidated";
    invoice.liquidationReason = reason.trim();
    for (const line of invoice.lines) {
      const stock = draft.stocks.find((row) => row.projectId === invoice.projectId && row.material === line.material);
      if (stock) stock.quantity = round3(Math.max(0, stock.quantity - line.quantity));
    }
    notify(draft, { author: actorName(), title: "Ликвидирована накладная", body: reason.trim(), href: "/app/invoices", critical: true, rule: true });
  }),
  verifyBlock: (blockId) => patch((draft) => {
    const block = draft.blocks.find((row) => row.id === blockId);
    if (!block) return;
    block.lastVerifiedAt = draft.today;
    notify(draft, { author: actorName(), title: "График проверен", body: `${block.name}: без изменений`, href: "/app/schedule", critical: false, rule: false });
  }),
  setShowProgress: (blockId, value) => patch((draft) => {
    const block = draft.blocks.find((row) => row.id === blockId);
    if (block) block.showProgressToBuyers = value;
  }),
  toggleModule: (key, enabled) => patch((draft) => {
    draft.modules[key] = enabled;
  }),
  toggleRule: (id, active) => patch((draft) => {
    const rule = draft.rules.find((row) => row.id === id);
    if (rule) rule.active = active;
  }),
  setRuleThreshold: (id, thresholdUsd) => patch((draft) => {
    const rule = draft.rules.find((row) => row.id === id);
    if (rule) rule.thresholdUsd = thresholdUsd;
  }),
  addExchangeRate: (buyUsdToTjs) => patch((draft) => {
    const user = draft.users.find((item) => item.role === draft.role);
    draft.rates.push({
      id: `fx-${draft.rates.length + 1}`,
      effectiveFrom: `${draft.today}T12:00:00`,
      buyUsdToTjs,
      sellTjsToUsd: round2(1 / buyUsdToTjs) === 0 ? 0.09 : round2(10000 / buyUsdToTjs) / 10000,
      createdBy: user?.email ?? "director@wedom.demo",
    });
    draft.audit.unshift({
      id: `au-${draft.audit.length + 1}`,
      at: `${draft.today}T12:00:00`,
      actor: actorName(),
      action: "exchange_rate",
      entity: "rate",
      entityId: `fx-${draft.rates.length}`,
      reason: null,
    });
  }),
  payPayroll: (rowId) => patch((draft) => {
    const row = draft.payroll.find((item) => item.id === rowId);
    if (!row || row.paid) return;
    const net = round2(row.baseSalary + row.bonus - row.advance - row.deduction);
    row.paid = true;
    const account = draft.accounts.find((item) => item.id === "acc-bank-tjs");
    if (account) account.balance = round2(sub2(account.balance, net));
    const employee = draft.employees.find((item) => item.id === row.employeeId);
    draft.cashTx.unshift({
      id: `cash-payr-${row.id}`,
      number: `КО-ЗП-${row.employeeId}`,
      txDate: draft.today,
      type: "expense",
      accountId: "acc-bank-tjs",
      counterAccountId: null,
      projectId: null,
      categoryId: "cat-salary",
      contractId: null,
      counterpartyId: null,
      currency: "TJS",
      amount: net,
      exchangeRate: rateOn(draft),
      amountUsd: round2(net / rateOn(draft)),
      amountTjs: net,
      balanceAfter: account?.balance ?? 0,
      purpose: `Зарплата ${employee?.fullName ?? ""} за ${row.period}`,
      status: "posted",
      liquidationReason: null,
      liquidatedBy: null,
      paymentId: null,
    });
  }),
  accrueHousing: (period, tariff) => patch((draft) => {
    const units = draft.units.filter((unit) => {
      const block = draft.blocks.find((item) => item.id === unit.blockId);
      return block?.constructionStatus === "commissioned" && unit.category !== "parking";
    });
    for (const unit of units) {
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
    }
  }),
  payHousing: (chargeId, amount) => patch((draft) => {
    const row = draft.housingCharges.find((item) => item.id === chargeId);
    if (!row) return;
    row.paid = round2(Math.min(row.charged, row.paid + amount));
  }),
  addHousingRequest: (input) => patch((draft) => {
    const client = draft.clients.find((item) => item.id === `cl-${input.unitId}`);
    draft.housingRequests.unshift({
      id: `hr-${draft.housingRequests.length + 5}`,
      unitId: input.unitId,
      at: `${draft.today}T12:00:00`,
      author: client?.fullName ?? "Собственник",
      phone: input.phone,
      text: input.text,
      status: "open",
    });
  }),
  closeHousingRequest: (id) => patch((draft) => {
    const row = draft.housingRequests.find((item) => item.id === id);
    if (row) row.status = "done";
  }),
  loginPortal: (phone) => {
    const needle = phoneDigits(phone);
    if (needle.length < 9) return { ok: false as const, reason: "Номер не найден среди покупателей" };
    const matches = state.clients.filter((client) => phoneDigits(client.phone) === needle);
    if (matches.length === 0) return { ok: false as const, reason: "Номер не найден среди покупателей" };
    if (matches.length > 1) return { ok: false as const, reason: "Номер-дубль. Вход закрыт, пока офис не разведёт карточки." };
    const client = matches[0];
    if (!client.portalActive) return { ok: false as const, reason: "Кабинет для этого номера ещё не открыт" };
    patch((draft) => {
      draft.portalClientId = client.id;
      const session = draft.portalSessions.find((item) => item.clientId === client.id);
      if (session) session.lastSeen = `${draft.today}T12:30:00`;
      else draft.portalSessions.unshift({ clientId: client.id, lastSeen: `${draft.today}T12:30:00`, devices: 1 });
    });
    return { ok: true as const };
  },
  logoutPortal: () => patch((draft) => {
    draft.portalClientId = null;
  }),
  closePortalSession: (clientId) => patch((draft) => {
    const client = draft.clients.find((item) => item.id === clientId);
    if (client) client.portalActive = false;
    draft.portalSessions = draft.portalSessions.filter((item) => item.clientId !== clientId);
    if (draft.portalClientId === clientId) draft.portalClientId = null;
  }),
  addProject: (input) => patch((draft) => {
    draft.projects.push({ id: `prj-${draft.projects.length + 1}`, name: input.name, address: input.address, status: "active" });
  }),
  addBlock: (input) => patch((draft) => {
    draft.blocks.push({
      id: `blk-${draft.blocks.length + 1}`,
      projectId: input.projectId,
      name: input.name,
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
  }),
  addUnit: (input) => patch((draft) => {
    const block = draft.blocks.find((item) => item.id === input.blockId);
    if (!block) return;
    draft.units.push({
      id: `unt-${input.blockId}-${input.unitNumber}-${draft.units.length}`,
      blockId: input.blockId,
      projectId: block.projectId,
      entrance: input.entrance,
      floor: input.floor,
      unitNumber: input.unitNumber,
      category: input.category,
      rooms: input.rooms,
      areaSqm: input.areaSqm,
      pricePerSqm: input.pricePerSqm,
      currency: input.currency,
      status: "available",
    });
  }),
  addEmployee: (input) => patch((draft) => {
    const id = `emp-${draft.employees.length + 1}`;
    draft.employees.push({ id, fullName: input.fullName, position: input.position, department: input.department, phone: input.phone, salaryTjs: input.salaryTjs, salesPercent: 0, status: "active" });
  }),
  addCounterparty: (input) => patch((draft) => {
    draft.counterparties.push({ id: `cp-${draft.counterparties.length + 1}`, ...input });
  }),
  addAccount: (input) => patch((draft) => {
    draft.accounts.push({ id: `acc-${draft.accounts.length + 1}`, name: input.name, type: input.type, currency: input.currency, balance: 0, cashierIds: [] });
  }),
  addCategory: (input) => patch((draft) => {
    draft.categories.push({ id: `cat-${draft.categories.length + 1}`, kind: input.kind, name: input.name, parentId: null });
  }),
  addSmsTemplate: (input) => patch((draft) => {
    draft.smsTemplates.push({ id: `sms-${draft.smsTemplates.length + 1}`, ...input });
  }),
  cancelRequisition: (id) => patch((draft) => {
    const req = draft.requisitions.find((row) => row.id === id);
    if (!req || req.status !== "open") return;
    req.status = "cancelled";
  }),
  addAsset: (input) => patch((draft) => {
    draft.assets.push({ id: `as-${draft.assets.length + 10}`, ...input });
  }),
  setPlannedBudget: (blockId, plannedBudgetTjs) => patch((draft) => {
    const block = draft.blocks.find((row) => row.id === blockId);
    if (block) block.plannedBudgetTjs = round2(Math.max(0, plannedBudgetTjs));
  }),
  setFacadeImage: (blockId, dataUrl) => {
    if (dataUrl && dataUrl.length > 1_500_000) return { ok: false as const, reason: "Файл больше 1,5 МБ. Сожмите рендер." };
    let found = false;
    patch((draft) => {
      const block = draft.blocks.find((row) => row.id === blockId);
      if (!block) return;
      found = true;
      block.facadeImageUrl = dataUrl;
    });
    return found ? { ok: true as const } : { ok: false as const, reason: "Блок не найден" };
  },
  importUnits: (input) => {
    let added = 0;
    let skipped = 0;
    patch((draft) => {
      const block = draft.blocks.find((row) => row.id === input.blockId);
      if (!block) return;
      for (const row of input.rows) {
        const number = row.unitNumber.trim();
        if (!number || row.areaSqm <= 0) {
          skipped += 1;
          continue;
        }
        const exists = draft.units.some((unit) => unit.blockId === block.id && unit.unitNumber === number);
        if (exists) {
          skipped += 1;
          continue;
        }
        draft.units.push({
          id: `unt-${block.id}-${number}-${draft.units.length}`,
          blockId: block.id,
          projectId: block.projectId,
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
    return { added, skipped };
  },
  addUser: (input) => {
    const email = input.email.trim().toLowerCase();
    if (!input.fullName.trim() || !email.includes("@")) return { ok: false as const, reason: "Нужны ФИО и почта" };
    if (state.users.some((user) => user.email.toLowerCase() === email)) return { ok: false as const, reason: "Такая почта уже есть" };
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
      });
    });
    return { ok: true as const };
  },
  login: (email) => {
    const user = state.users.find((item) => item.active && item.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) return { ok: false as const, reason: "Сотрудник с такой почтой не найден" };
    patch((draft) => {
      draft.sessionUserId = user.id;
      draft.role = user.role;
    });
    return { ok: true as const };
  },
  logout: () => patch((draft) => {
    draft.sessionUserId = null;
  }),
  updateConstruction: (id, progressPct) => patch((draft) => {
    const row = draft.construction.find((item) => item.id === id);
    if (!row) return;
    row.progressPct = Math.max(0, Math.min(100, progressPct));
    const blockRows = draft.construction.filter((item) => item.blockId === row.blockId);
    const block = draft.blocks.find((item) => item.id === row.blockId);
    if (block) {
      block.readinessPct = round2(blockRows.reduce((acc, item) => acc + item.progressPct, 0) / blockRows.length);
      block.currentStage = row.stageName;
    }
  }),
};

export function monthLabel(period: string) {
  return monthKey(period);
}
