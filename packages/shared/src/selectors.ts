import { licenseQuote } from "./billing";
import { daysBetween, monthKey, shiftDays } from "./dates";
import { add2, DEFAULT_USD_TO_TJS, mul2, round2, sub2, sum2 } from "./money";
import type {
  ConstructionTask,
  Contract,
  Currency,
  AppState,
  ScheduleItem,
  Unit,
} from "./types";
import { TODAY } from "./types";

export function currentRate(state: AppState) {
  // Same winner as the API's quotesOnDate(): newest timestamp, then the larger id.
  return [...state.rates].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom) || a.id.localeCompare(b.id)).at(-1);
}

export function projectById(state: AppState, id: string | null | undefined) {
  return state.projects.find((item) => item.id === id);
}

export function blockById(state: AppState, id: string | null | undefined) {
  return state.blocks.find((item) => item.id === id);
}

export function unitById(state: AppState, id: string | null | undefined) {
  return state.units.find((item) => item.id === id);
}

export function clientById(state: AppState, id: string | null | undefined) {
  return state.clients.find((item) => item.id === id);
}

export function employeeById(state: AppState, id: string | null | undefined) {
  return state.employees.find((item) => item.id === id);
}

export function accountById(state: AppState, id: string | null | undefined) {
  return state.accounts.find((item) => item.id === id);
}

export function categoryById(state: AppState, id: string | null | undefined) {
  return state.categories.find((item) => item.id === id);
}

export function counterpartyById(state: AppState, id: string | null | undefined) {
  return state.counterparties.find((item) => item.id === id);
}

export function unitTotal(unit: Pick<Unit, "areaSqm" | "pricePerSqm">) {
  return mul2(unit.areaSqm, unit.pricePerSqm);
}

export function scheduleStatus(item: ScheduleItem, today = TODAY): "pending" | "partial" | "paid" | "overdue" {
  if (item.paidAmount >= item.plannedAmount - 0.001) return "paid";
  if (item.dueDate < today) return "overdue";
  if (item.paidAmount > 0) return "partial";
  return "pending";
}

export interface ContractFacts {
  paid: number;
  remaining: number;
  shouldHavePaid: number;
  deviation: number;
  overdue: number;
  nextAmount: number;
  nextDate: string | null;
  earliestOverdueDate: string | null;
  daysOverdue: number;
  paidPercent: number;
}

export function contractFacts(state: AppState, contract: Contract, today = TODAY): ContractFacts {
  const posted = state.payments.filter((payment) => payment.contractId === contract.id && payment.status === "posted");
  const paid = sum2(posted.map((payment) => payment.amount));
  const items = state.scheduleItems
    .filter((item) => item.contractId === contract.id)
    .sort((a, b) => a.installmentNumber - b.installmentNumber);
  // A payment due today is not overdue until the day ends; matches scheduleStatus().
  const duePlanned = sum2(items.filter((item) => item.dueDate < today).map((item) => item.plannedAmount));
  const shouldHavePaid = add2(contract.downPayment, duePlanned);
  const deviation = round2(sub2(paid, shouldHavePaid));
  const overdue = deviation < 0 ? round2(Math.abs(deviation)) : 0;
  const next = items.find((item) => item.paidAmount < item.plannedAmount - 0.001);
  const overdueItems = items.filter((item) => scheduleStatus(item, today) === "overdue");
  const earliest = overdueItems[0];
  return {
    paid,
    remaining: round2(Math.max(0, sub2(contract.totalAmount, paid))),
    shouldHavePaid,
    deviation,
    overdue,
    nextAmount: next ? round2(sub2(next.plannedAmount, next.paidAmount)) : 0,
    nextDate: next?.dueDate ?? null,
    earliestOverdueDate: earliest?.dueDate ?? null,
    daysOverdue: earliest ? Math.max(0, daysBetween(earliest.dueDate, today)) : 0,
    paidPercent: contract.totalAmount > 0 ? round2((paid / contract.totalAmount) * 100) : 0,
  };
}

export function postedCash(state: AppState) {
  return state.cashTx.filter((tx) => tx.status === "posted");
}

export interface DebtRow {
  id: string;
  status: "overdue" | "open";
  date: string;
  projectName: string;
  counterparty: string;
  phone: string;
  kind: "дольщик" | "поставщик" | "сотрудник" | "прочий долг";
  currency: Currency;
  amount: number;
  paid: number;
  paidPercent: number;
  deviation: number;
  days: number;
  dueNow: number;
  remaining: number;
  href: string;
}

export function debtRows(state: AppState): DebtRow[] {
  const rows: DebtRow[] = [];
  for (const contract of state.contracts) {
    if (contract.status === "terminated") continue;
    const facts = contractFacts(state, contract, state.today);
    if (facts.remaining <= 0 && facts.overdue <= 0) continue;
    const unit = unitById(state, contract.unitId);
    const client = clientById(state, contract.clientId);
    const project = projectById(state, unit?.projectId);
    rows.push({
      id: contract.id,
      status: facts.overdue > 0 ? "overdue" : "open",
      date: facts.overdue > 0 ? facts.earliestOverdueDate ?? contract.signedDate : facts.nextDate ?? contract.signedDate,
      projectName: project?.name ?? "",
      counterparty: client?.fullName ?? "",
      phone: client?.phone ?? "",
      kind: "дольщик",
      currency: contract.currency,
      amount: contract.totalAmount,
      paid: facts.paid,
      paidPercent: facts.paidPercent,
      deviation: facts.deviation,
      days: facts.daysOverdue,
      dueNow: facts.overdue > 0 ? facts.overdue : facts.nextAmount,
      remaining: facts.remaining,
      href: "/crm/contracts",
    });
  }
  // Долги поставщикам — это кредиторка (payableRows), в дебиторке только то, что должны нам покупатели.
  return rows.sort((a, b) => b.days - a.days);
}

/**
 * Supplier invoices on debt with the part already covered by posted cash expenses to the same counterparty
 * in the same currency. Payments fill the oldest invoice first; the cash leg of an invoice paid on the spot
 * (`cash-inv-…`) is excluded because that invoice is not in this register.
 */
export function payableRows(state: AppState) {
  const invoices = state.invoices
    .filter((invoice) => invoice.status === "posted" && invoice.settlement === "debt")
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  const pools = new Map<string, { date: string; id: string; left: number }[]>();
  for (const tx of state.cashTx) {
    if (tx.type !== "expense" || tx.status !== "posted" || !tx.counterpartyId) continue;
    if (tx.id.startsWith("cash-inv-")) continue;
    const key = `${tx.counterpartyId}|${tx.currency}`;
    const list = pools.get(key) ?? [];
    list.push({ date: tx.txDate, id: tx.id, left: tx.amount });
    pools.set(key, list);
  }
  for (const list of pools.values()) list.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  const paidById = new Map<string, number>();
  for (const invoice of invoices) {
    const list = pools.get(`${invoice.counterpartyId}|${invoice.currency}`) ?? [];
    let left = invoice.amount;
    let paid = 0;
    for (const payment of list) {
      if (left <= 0.001) break;
      if (payment.left <= 0.001) continue;
      const take = round2(Math.min(payment.left, left));
      payment.left = round2(sub2(payment.left, take));
      left = round2(sub2(left, take));
      paid = add2(paid, take);
    }
    paidById.set(invoice.id, paid);
  }

  return invoices.map((invoice) => {
    const paid = round2(paidById.get(invoice.id) ?? 0);
    return {
      ...invoice,
      supplier: counterpartyById(state, invoice.counterpartyId)?.name ?? "",
      projectName: projectById(state, invoice.projectId)?.name ?? "",
      paid,
      remaining: round2(Math.max(0, sub2(invoice.amount, paid))),
    };
  });
}

export interface ProjectSummaryRow {
  id: string;
  label: string;
  fundCount: number;
  fundArea: number;
  soldCount: number;
  soldArea: number;
  soldPercent: number;
  freeCount: number;
  freeArea: number;
  contractSumUsd: number;
  paidUsd: number;
  /** Оплачено в сомони по курсу дня каждого платежа — как в разделе «Платежи». */
  paidTjs: number;
  revenuePercent: number;
  debtUsd: number;
}

function toUsd(amount: number, currency: Currency, rate: number) {
  return currency === "USD" ? amount : round2(amount / rate);
}

/**
 * A register can mix dollar and somoni rows, and adding them is not a total. A slice that holds one currency keeps it;
 * a mixed one is priced into dollars with the office's current buy quote, so header sums stay readable and honest.
 */
export function moneyBasis(state: AppState, currencies: Currency[]): {
  base: Currency;
  amount: (value: number, currency: Currency) => number;
} {
  const rate = currentRate(state)?.buyUsdToTjs ?? DEFAULT_USD_TO_TJS;
  const hasUsd = currencies.includes("USD");
  const hasTjs = currencies.includes("TJS");
  const base: Currency = hasUsd && hasTjs ? "USD" : hasTjs ? "TJS" : "USD";
  const amount = (value: number, currency: Currency) =>
    currency === base ? round2(value) : base === "USD" ? round2(value / rate) : mul2(value, rate);
  return { base, amount };
}

export function projectSummary(state: AppState): ProjectSummaryRow[] {
  const rate = currentRate(state)?.buyUsdToTjs ?? DEFAULT_USD_TO_TJS;
  // Проведённые платежи по договору вместе с договорами, из которых он переоформлен: их деньги зачтены в него.
  const postedByContract = new Map<string, { usd: number; tjs: number }>();
  for (const payment of state.payments) {
    if (payment.status !== "posted" || !payment.contractId) continue;
    const prev = postedByContract.get(payment.contractId) ?? { usd: 0, tjs: 0 };
    postedByContract.set(payment.contractId, { usd: prev.usd + payment.amountUsd, tjs: prev.tjs + payment.amountTjs });
  }
  const paidOf = (contract: AppState["contracts"][number]) => {
    let usd = 0;
    let tjs = 0;
    const seen = new Set<string>();
    for (let current: AppState["contracts"][number] | undefined = contract; current && !seen.has(current.id); ) {
      seen.add(current.id);
      const sums = postedByContract.get(current.id);
      if (sums) {
        usd += sums.usd;
        tjs += sums.tjs;
      }
      const fromId: string | null | undefined = current.reissuedFromId;
      current = fromId ? state.contracts.find((row) => row.id === fromId) : undefined;
    }
    return { usd, tjs };
  };
  return state.blocks.map((block) => {
    const project = projectById(state, block.projectId);
    const units = state.units.filter((unit) => unit.blockId === block.id);
    const fundArea = sum2(units.map((unit) => unit.areaSqm));
    const sold = units.filter((unit) => unit.status === "sold" || unit.status === "installment");
    // Бронь — не свободное помещение: на главной и в шахматке она считается отдельно, и отчёт должен сходиться с ними.
    const free = units.filter((unit) => unit.status === "available");
    const contracts = state.contracts.filter((contract) => contract.status !== "terminated" && unitById(state, contract.unitId)?.blockId === block.id);
    const contractSumUsd = sum2(contracts.map((contract) => toUsd(contract.totalAmount, contract.currency, rate)));
    // state.today, not the TODAY constant of the sample: a live tenant's debts are due against the real calendar.
    // Оплачено — по эквивалентам на дату платежа, тот же источник, что итог раздела «Платежи», а не пересчёт по сегодняшнему курсу.
    const paid = contracts.map(paidOf);
    const paidUsd = round2(sum2(paid.map((row) => row.usd)));
    const paidTjs = round2(sum2(paid.map((row) => row.tjs)));
    const debtUsd = sum2(contracts.map((contract) => toUsd(contractFacts(state, contract, state.today).remaining, contract.currency, rate)));
    return {
      id: block.id,
      label: `${project?.name ?? ""} · ${block.name}`,
      fundCount: units.length,
      fundArea,
      soldCount: sold.length,
      soldArea: sum2(sold.map((unit) => unit.areaSqm)),
      soldPercent: units.length ? round2((sold.length / units.length) * 100) : 0,
      freeCount: free.length,
      freeArea: sum2(free.map((unit) => unit.areaSqm)),
      contractSumUsd,
      paidUsd,
      paidTjs,
      revenuePercent: contractSumUsd ? round2((paidUsd / contractSumUsd) * 100) : 0,
      debtUsd,
    };
  });
}

export function cashflow(state: AppState) {
  const map = new Map<string, { month: string; incomeUsd: number; expenseUsd: number; incomeTjs: number; expenseTjs: number }>();
  for (const tx of postedCash(state)) {
    if (tx.type !== "income" && tx.type !== "expense") continue;
    const month = monthKey(tx.txDate);
    const row = map.get(month) ?? { month, incomeUsd: 0, expenseUsd: 0, incomeTjs: 0, expenseTjs: 0 };
    if (tx.type === "income") {
      row.incomeUsd = add2(row.incomeUsd, tx.amountUsd);
      row.incomeTjs = add2(row.incomeTjs, tx.amountTjs);
    } else {
      row.expenseUsd = add2(row.expenseUsd, tx.amountUsd);
      row.expenseTjs = add2(row.expenseTjs, tx.amountTjs);
    }
    map.set(month, row);
  }
  return [...map.values()].sort((a, b) => a.month.localeCompare(b.month));
}

export function moneyForecast(state: AppState) {
  const rate = currentRate(state)?.buyUsdToTjs ?? DEFAULT_USD_TO_TJS;
  const map = new Map<string, { month: string; usd: number; tjs: number }>();
  const overdue = { usd: 0, tjs: 0 };
  // Unpaid installments whose due date already passed stay collectible cash, so they are reported separately instead of vanishing.
  const add = (row: { usd: number; tjs: number }, gap: number, currency: Currency) => {
    if (currency === "USD") {
      row.usd = add2(row.usd, gap);
      row.tjs = add2(row.tjs, mul2(gap, rate));
    } else {
      row.tjs = add2(row.tjs, gap);
      row.usd = add2(row.usd, round2(gap / rate));
    }
  };
  for (const contract of state.contracts) {
    if (contract.status !== "active") continue;
    for (const item of state.scheduleItems) {
      if (item.contractId !== contract.id) continue;
      const gap = round2(sub2(item.plannedAmount, item.paidAmount));
      if (gap <= 0) continue;
      if (item.dueDate < state.today) {
        add(overdue, gap, contract.currency);
        continue;
      }
      const month = monthKey(item.dueDate);
      const row = map.get(month) ?? { month, usd: 0, tjs: 0 };
      add(row, gap, contract.currency);
      map.set(month, row);
    }
  }
  // Twelve months are shown one by one; everything due later is one row. Cutting the tail off made the total
  // smaller than the debt on long installment plans.
  const months = [...map.values()].sort((a, b) => a.month.localeCompare(b.month));
  const later = { usd: 0, tjs: 0 };
  for (const row of months.slice(12)) {
    later.usd = add2(later.usd, row.usd);
    later.tjs = add2(later.tjs, row.tjs);
  }
  return {
    rows: months.slice(0, 12),
    overdue,
    later,
  };
}

export type WorkStatus = "done" | "run" | "late" | "ahead";

export interface GanttRow {
  id: string;
  name: string;
  start: string;
  end: string;
  progress: number;
  delayDays: number;
  leftPct: number;
  widthPct: number;
  factStart: string | null;
  factEnd: string | null;
  factLeftPct: number;
  factWidthPct: number;
  status: WorkStatus;
  lateDays: number;
  afterId: string | null;
  afterName: string | null;
  offsetDays: number;
  note: string | null;
  costTjs: number | null;
}

export interface GanttModel {
  start: string;
  end: string;
  today: string;
  todayPct: number;
  readiness: number;
  rows: GanttRow[];
}

/** One construction work. Done closes on 100% or an actual end date; the rest follows the plan vs today. */
export function workStatus(task: ConstructionTask, today = TODAY): { status: WorkStatus; lateDays: number } {
  const finished = task.progressPct >= 100 || Boolean(task.factEnd);
  if (finished) return { status: "done", lateDays: 0 };
  // Срок прошёл, а работа не закрыта — она опаздывает, даже если опоздание ещё никто не внёс вручную.
  const overdueDays = task.plannedEnd < today ? Math.max(0, daysBetween(task.plannedEnd, today)) : 0;
  const lateDays = Math.max(task.delayDays, overdueDays, 0);
  if (lateDays > 0 && task.plannedEnd < today) return { status: "late", lateDays };
  if (task.plannedStart > today && !task.factStart) return { status: "ahead", lateDays: 0 };
  return { status: "run", lateDays };
}

/**
 * Этап, который идёт сейчас: начатая и не закрытая работа, иначе первая незавершённая по плану. Готовая на 100%
 * работа текущей уже не считается, даже если дату окончания не внесли.
 */
export function currentStageOf(state: Pick<AppState, "construction">, block: AppState["blocks"][number]): string {
  if (block.constructionStatus === "commissioned") return "Сдан";
  const works = state.construction
    .filter((task) => task.blockId === block.id)
    .sort((a, b) => a.plannedStart.localeCompare(b.plannedStart) || a.id.localeCompare(b.id));
  if (works.length === 0) return block.currentStage;
  const open = (task: ConstructionTask) => task.progressPct < 100 && !task.factEnd;
  const running = works.find((task) => open(task) && (task.factStart || task.progressPct > 0));
  return running?.stageName ?? works.find(open)?.stageName ?? block.currentStage;
}

/** Completion date stretched by the block's accumulated delay, until the block is commissioned. */
export function forecastCompletion(block: AppState["blocks"][number]) {
  if (block.constructionStatus === "commissioned") return null;
  const shift = Math.max(0, block.delayDays);
  return shift > 0 ? shiftDays(block.plannedCompletion, shift) : block.plannedCompletion;
}

export interface BlocksSummary {
  total: number;
  late: number;
  onSchedule: number;
  commissioned: number;
}

export function blocksSummary(state: AppState): BlocksSummary {
  let late = 0;
  let onSchedule = 0;
  let commissioned = 0;
  for (const block of state.blocks) {
    if (block.constructionStatus === "commissioned") commissioned += 1;
    else if (block.delayDays > 0) late += 1;
    else onSchedule += 1;
  }
  return { total: state.blocks.length, late, onSchedule, commissioned };
}

export function ganttModel(state: AppState, blockId: string): GanttModel | null {
  const tasks = state.construction.filter((task) => task.blockId === blockId);
  if (!tasks.length) return null;
  const start = tasks.map((row) => row.plannedStart).sort()[0];
  const end = tasks
    .flatMap((row) => [row.plannedEnd, row.factEnd ?? row.plannedEnd])
    .sort()
    .at(-1);
  if (!start || !end) return null;
  // Both bars count their last day, so the axis is one day wider than a plain difference: otherwise an actual
  // bar always looks a day longer than the plan it is compared with.
  const span = Math.max(1, daysBetween(start, end) + 1);
  const todayPct = Math.min(100, Math.max(0, (daysBetween(start, state.today) / span) * 100));
  const readiness = round2(tasks.reduce((acc, row) => acc + row.progressPct, 0) / tasks.length);
  const byId = new Map(tasks.map((task) => [task.id, task]));
  return {
    start,
    end,
    today: state.today,
    todayPct,
    readiness,
    rows: tasks.map((task) => {
      const width = Math.max(1.5, ((daysBetween(task.plannedStart, task.plannedEnd) + 1) / span) * 100);
      const left = (daysBetween(start, task.plannedStart) / span) * 100;
      const factEndIso = task.factEnd ?? (task.factStart ? (task.progressPct >= 100 ? task.plannedEnd : state.today) : null);
      const factStartIso = task.factStart ?? null;
      const factLeftPct = factStartIso ? (daysBetween(start, factStartIso) / span) * 100 : 0;
      const factWidthPct = factStartIso && factEndIso ? Math.max(1.5, ((daysBetween(factStartIso, factEndIso) + 1) / span) * 100) : 0;
      const { status, lateDays } = workStatus(task, state.today);
      const after = task.afterId ? byId.get(task.afterId) : undefined;
      return {
        id: task.id,
        name: task.stageName,
        start: task.plannedStart,
        end: task.plannedEnd,
        progress: task.progressPct,
        delayDays: task.delayDays,
        leftPct: left,
        widthPct: Math.min(width, 100 - left),
        factStart: factStartIso,
        factEnd: factEndIso,
        factLeftPct,
        factWidthPct,
        status,
        lateDays,
        afterId: task.afterId ?? null,
        afterName: after?.stageName ?? null,
        offsetDays: task.offsetDays,
        note: task.note ?? null,
        costTjs: task.costTjs ?? null,
      };
    }),
  };
}

export function duplicatePhones(state: AppState) {
  const map = new Map<string, string[]>();
  for (const client of state.clients) {
    const list = map.get(client.phone) ?? [];
    list.push(client.id);
    map.set(client.phone, list);
  }
  return [...map.entries()].filter(([, ids]) => ids.length > 1).map(([phone, ids]) => ({ phone, ids }));
}

export function payrollNet(row: { baseSalary: number; bonus: number; advance: number; deduction: number }) {
  return round2(row.baseSalary + row.bonus - row.advance - row.deduction);
}

export function stockValue(state: AppState) {
  const usd = sum2(state.stocks.map((row) => mul2(row.quantity, row.avgPriceUsd)));
  const tjs = sum2(state.stocks.map((row) => mul2(row.quantity, row.avgPriceTjs)));
  return { usd, tjs };
}

/** Live tenants create their own category ids, so the house-maintenance expense is matched by name. */
export function houseCategoryIds(state: AppState): Set<string> {
  const ids = new Set(
    state.categories
      .filter((category) => category.name.trim().toLocaleLowerCase("ru") === "обслуживание дома")
      .map((category) => category.id),
  );
  ids.add("cat-house");
  return ids;
}

/**
 * What a ЖК actually spent on construction, in somoni: posted expense orders of the project. A refund to a buyer of a
 * terminated contract carries the project too, and so does upkeep of a delivered house; neither is construction, and
 * both used to inflate «Бюджет стройки».
 */
export function constructionFact(state: AppState): Map<string, number> {
  const house = houseCategoryIds(state);
  const fact = new Map<string, number>();
  for (const tx of state.cashTx) {
    if (tx.type !== "expense" || tx.status !== "posted" || !tx.projectId) continue;
    if (tx.contractId || tx.id.startsWith("cash-refund-")) continue;
    if (house.has(tx.categoryId ?? "")) continue;
    fact.set(tx.projectId, add2(fact.get(tx.projectId) ?? 0, tx.amountTjs));
  }
  return fact;
}

export function housingSummary(state: AppState) {
  const charged = sum2(state.housingCharges.map((row) => row.charged));
  const collected = sum2(state.housingCharges.map((row) => row.paid));
  const house = houseCategoryIds(state);
  const spent = sum2(
    state.cashTx
      .filter((tx) => tx.status === "posted" && tx.type === "expense" && house.has(tx.categoryId ?? ""))
      .map((tx) => tx.amountTjs),
  );
  return { charged, collected, spent, debt: round2(sub2(charged, collected)) };
}

export function licenseOf(state: AppState) {
  return licenseQuote(state.units, state.blocks, state.tenant.tariffPerUnit, state.tenant.minAnnualFee);
}

export function unreadCount(state: AppState) {
  return state.notifications.filter((item) => !item.read).length;
}

export function criticalCount(state: AppState) {
  return state.notifications.filter((item) => !item.read && item.critical).length;
}
