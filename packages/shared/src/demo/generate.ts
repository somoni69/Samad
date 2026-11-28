import { paradiseHallExample } from "./paradise";
import { addMonths, daysBetween } from "../dates";
import { MODULES } from "../modules";
import { add2, equivalents, mul2, round2, round3, sellOf, sub2, DEFAULT_USD_TO_TJS } from "../money";
import { buildEqualSchedule } from "../schedule";
import type {
  Account,
  AppNotification,
  Asset,
  Block,
  CashTransaction,
  Client,
  ClientPayment,
  ConstructionTask,
  Contract,
  Counterparty,
  DemoState,
  Employee,
  HousingCharge,
  InvoiceLine,
  Lead,
  PayrollRow,
  Requisition,
  ScheduleItem,
  Stock,
  SupplierInvoice,
  Unit,
  UnitCategory,
  WorkTask,
} from "../types";
import { TODAY } from "../types";

const RATE = DEFAULT_USD_TO_TJS;

function rng(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LAST = ["Азизов", "Каримова", "Юсупов", "Нурматова", "Саидов", "Рахимова", "Холматов", "Бобоева", "Мирзоев", "Давлатова", "Эргашев", "Собирова", "Камолов", "Исмоилова", "Шарипов", "Одинаева"];
const FIRST_M = ["Фаррух", "Рустам", "Шерзод", "Бахтиёр", "Джамшед", "Алишер", "Фирдавс", "Комрон"];
const FIRST_F = ["Мадина", "Нигора", "Зарина", "Фотима", "Мехрангез", "Саодат", "Дилафруз", "Шахло"];
const PAT_M = ["Каримович", "Шерзодович", "Рахимович", "Абдуллоевич", "Саидович", "Юсупович"];
const PAT_F = ["Каримовна", "Шерзодовна", "Рахимовна", "Абдуллоевна", "Саидовна", "Юсуповна"];

function person(index: number) {
  const female = index % 2 === 1;
  const last = LAST[index % LAST.length];
  const first = female ? FIRST_F[index % FIRST_F.length] : FIRST_M[index % FIRST_M.length];
  const pat = female ? PAT_F[index % PAT_F.length] : PAT_M[index % PAT_M.length];
  const tail = String(1000000 + index * 137).padStart(7, "0").slice(0, 7);
  const phone = `+992 9${index % 2} ${tail.slice(0, 3)} ${tail.slice(3, 5)} ${tail.slice(5, 7)}`;
  return {
    fullName: `${last} ${first} ${pat}`,
    phone,
    female,
  };
}

function unitPrice(unit: Pick<Unit, "areaSqm" | "pricePerSqm">) {
  return mul2(unit.areaSqm, unit.pricePerSqm);
}

export function createInitialState(): DemoState {
  const random = rng(20261015);
  const employees: Employee[] = [
    { id: "emp-dir", fullName: "Рахимов Зафар Абдуллоевич", position: "Директор", department: "Руководство", phone: "+992 91 700 10 01", salaryTjs: 18000, salesPercent: 0, status: "active" },
    { id: "emp-acc", fullName: "Собирова Нигора Рахимовна", position: "Главный бухгалтер", department: "Финансы", phone: "+992 91 700 10 02", salaryTjs: 12000, salesPercent: 0, status: "active" },
    { id: "emp-cash", fullName: "Юсупов Комрон Саидович", position: "Кассир", department: "Финансы", phone: "+992 91 700 10 03", salaryTjs: 6500, salesPercent: 0, status: "active" },
    { id: "emp-rop", fullName: "Каримова Мадина Шерзодовна", position: "Руководитель отдела продаж", department: "Продажи", phone: "+992 91 700 10 04", salaryTjs: 9000, salesPercent: 0.4, status: "active" },
    { id: "emp-m1", fullName: "Саидов Алишер Юсупович", position: "Менеджер продаж", department: "Продажи", phone: "+992 91 700 10 05", salaryTjs: 5500, salesPercent: 1.2, status: "active" },
    { id: "emp-m2", fullName: "Исмоилова Зарина Каримовна", position: "Менеджер продаж", department: "Продажи", phone: "+992 91 700 10 06", salaryTjs: 5500, salesPercent: 1.2, status: "active" },
    { id: "emp-sup", fullName: "Холматов Фирдавс Рахимович", position: "Снабженец", department: "Снабжение", phone: "+992 91 700 10 07", salaryTjs: 7000, salesPercent: 0, status: "active" },
    { id: "emp-wh", fullName: "Эргашев Рустам Абдуллоевич", position: "Кладовщик", department: "Склад", phone: "+992 91 700 10 08", salaryTjs: 5000, salesPercent: 0, status: "active" },
    { id: "emp-for", fullName: "Мирзоев Бахтиёр Саидович", position: "Прораб", department: "Стройка", phone: "+992 91 700 10 09", salaryTjs: 8500, salesPercent: 0, status: "active" },
    { id: "emp-uk", fullName: "Давлатова Шахло Юсуповна", position: "Управляющий ЖКХ", department: "Эксплуатация", phone: "+992 91 700 10 10", salaryTjs: 6000, salesPercent: 0, status: "active" },
  ];

  const users = [
    { id: "usr-dir", employeeId: "emp-dir", email: "director@samad.demo", phone: "+992 91 700 10 01", role: "director" as const, active: true },
    { id: "usr-acc", employeeId: "emp-acc", email: "buh@samad.demo", phone: "+992 91 700 10 02", role: "accountant" as const, active: true },
    { id: "usr-cash", employeeId: "emp-cash", email: "kassa@samad.demo", phone: "+992 91 700 10 03", role: "cashier" as const, active: true },
    { id: "usr-rop", employeeId: "emp-rop", email: "rop@samad.demo", phone: "+992 91 700 10 04", role: "sales_head" as const, active: true },
    { id: "usr-m1", employeeId: "emp-m1", email: "manager1@samad.demo", phone: "+992 91 700 10 05", role: "sales_manager" as const, active: true },
    { id: "usr-m2", employeeId: "emp-m2", email: "manager2@samad.demo", phone: "+992 91 700 10 06", role: "sales_manager" as const, active: true },
    { id: "usr-sup", employeeId: "emp-sup", email: "supply@samad.demo", phone: "+992 91 700 10 07", role: "supply" as const, active: true },
    { id: "usr-wh", employeeId: "emp-wh", email: "sklad@samad.demo", phone: "+992 91 700 10 08", role: "storekeeper" as const, active: true },
    { id: "usr-for", employeeId: "emp-for", email: "prorab@samad.demo", phone: "+992 91 700 10 09", role: "foreman" as const, active: true },
    { id: "usr-uk", employeeId: "emp-uk", email: "uk@samad.demo", phone: "+992 91 700 10 10", role: "housing" as const, active: true },
  ];

  const projects = [
    { id: "prj-park", name: "ЖК Демо-Парк", address: "ул. Фаттохова, 12, Душанбе", status: "active" as const },
    { id: "prj-sample", name: "ЖК Образец", address: "пр. Саади, 48, Душанбе", status: "active" as const },
    { id: "prj-example", name: "ЖК Пример", address: "ул. Борбад, 7, Душанбе", status: "active" as const },
  ];

  const blocks: Block[] = [
    { id: "blk-park-a", projectId: "prj-park", name: "Блок А", floors: 9, entrances: 2, constructionStatus: "building", plannedCompletion: "2026-12-20", commissionedAt: null, showProgressToBuyers: true, readinessPct: 57, delayDays: 24, currentStage: "Кладка", foremanId: "emp-for", lastVerifiedAt: "2026-10-12", plannedBudgetTjs: 4200000, facadeImageUrl: "/img/facade/facade-park-a.png" },
    { id: "blk-park-b", projectId: "prj-park", name: "Блок Б", floors: 6, entrances: 1, constructionStatus: "building", plannedCompletion: "2027-04-30", commissionedAt: null, showProgressToBuyers: false, readinessPct: 27, delayDays: 0, currentStage: "Фундамент", foremanId: "emp-for", lastVerifiedAt: "2026-10-10", plannedBudgetTjs: 1800000, facadeImageUrl: "/img/facade/facade-park-b.png" },
    { id: "blk-park-c", projectId: "prj-park", name: "Блок В", floors: 8, entrances: 2, constructionStatus: "building", plannedCompletion: "2027-08-30", commissionedAt: null, showProgressToBuyers: false, readinessPct: 12, delayDays: 0, currentStage: "Котлован", foremanId: "emp-for", lastVerifiedAt: "2026-10-09", plannedBudgetTjs: 5200000, facadeImageUrl: "/img/facade/facade-park-c.png" },
    { id: "blk-sample", projectId: "prj-sample", name: "Блок 1", floors: 12, entrances: 2, constructionStatus: "building", plannedCompletion: "2027-08-15", commissionedAt: null, showProgressToBuyers: true, readinessPct: 29, delayDays: 0, currentStage: "Котлован", foremanId: "emp-for", lastVerifiedAt: "2026-10-08", plannedBudgetTjs: 6100000, facadeImageUrl: null },
    { id: "blk-example", projectId: "prj-example", name: "Блок 1", floors: 5, entrances: 2, constructionStatus: "commissioned", plannedCompletion: "2026-05-30", commissionedAt: "2026-06-01", showProgressToBuyers: true, readinessPct: 100, delayDays: 0, currentStage: "Сдан", foremanId: "emp-uk", lastVerifiedAt: "2026-06-01", plannedBudgetTjs: 2400000, facadeImageUrl: null },
  ];

  const layouts: Record<string, { perEntrance: number }> = {
    "blk-park-a": { perEntrance: 4 },
    "blk-park-b": { perEntrance: 4 },
    "blk-park-c": { perEntrance: 3 },
    "blk-sample": { perEntrance: 3 },
    "blk-example": { perEntrance: 2 },
  };

  const units: Unit[] = [];
  for (const block of blocks) {
    const per = layouts[block.id].perEntrance;
    for (let floor = 1; floor <= block.floors; floor += 1) {
      for (let entrance = 1; entrance <= block.entrances; entrance += 1) {
        for (let index = 1; index <= per; index += 1) {
          const slot = (entrance - 1) * per + index;
          const number = String(floor * 100 + slot);
          const commercial = floor === 1 && index === per;
          const parking = floor === 1 && index === 1 && block.id !== "blk-example";
          let category: UnitCategory = "apartment";
          let rooms = [1, 2, 3, 2][(index - 1) % 4];
          let area = [46.2, 62.4, 84.8, 67.1][(index - 1) % 4];
          let price = 850 + floor * 8 + (rooms - 1) * 20;
          if (floor === block.floors && rooms === 3) {
            category = "penthouse";
            area = 112.5;
            price = 1200;
            rooms = 4;
          }
          if (commercial) {
            category = "commercial";
            rooms = 0;
            area = 78.4;
            price = 1400;
          }
          if (parking) {
            category = "parking";
            rooms = 0;
            area = 13.5;
            price = 620;
          }
          area = round2(area + (floor % 3) * 0.3);
          const currency = parking ? "TJS" as const : "USD" as const;
          const pricePerSqm = currency === "TJS" ? mul2(price, RATE) : price;
          const id = `unt-${block.id}-${number}`;
          let status: Unit["status"] = "available";
          if (block.constructionStatus === "commissioned") status = "sold";
          else {
            const roll = random();
            if (roll < 0.18) status = "sold";
            else if (roll < 0.42) status = "installment";
            else if (roll < 0.52) status = "reserved";
          }
          units.push({
            id,
            blockId: block.id,
            projectId: block.projectId,
            entrance,
            floor,
            unitNumber: number,
            category,
            rooms,
            areaSqm: area,
            pricePerSqm,
            currency,
            status,
          });
        }
      }
    }
  }

  const clients: Client[] = [];
  const contracts: Contract[] = [];
  const scheduleItems: ScheduleItem[] = [];
  const payments: ClientPayment[] = [];
  let personIndex = 0;
  let contractSeq = 1;

  const occupied = units.filter((unit) => unit.status !== "available");
  for (const unit of occupied) {
    const who = person(personIndex);
    personIndex += 1;
    const client: Client = {
      id: `cl-${unit.id}`,
      fullName: who.fullName,
      phone: who.phone,
      birthDate: `${1978 + (personIndex % 20)}-0${(personIndex % 8) + 1}-${String((personIndex % 27) + 1).padStart(2, "0")}`,
      passportSeries: `A ${String(4500000 + personIndex).slice(0, 7)}`,
      passportIssuedBy: "ОВД Душанбе",
      passportIssuedAt: "2018-04-12",
      inn: String(100000000 + personIndex * 97).slice(0, 9),
      address: "г. Душанбе",
      note: "",
      portalActive: unit.status === "installment" || unit.status === "sold",
    };
    clients.push(client);
    if (unit.status === "reserved") continue;

    const total = unitPrice(unit);
    const down = unit.status === "sold" ? total : round2(total * 0.3);
    const signed = unit.blockId === "blk-example" ? "2025-11-20" : addMonthsSigned(personIndex);
    const count = unit.status === "sold" ? 0 : 12;
    const managerId = personIndex % 2 === 0 ? "emp-m1" : "emp-m2";
    const contract: Contract = {
      id: `ct-${unit.id}`,
      number: `ВД-2026-${String(contractSeq).padStart(3, "0")}`,
      unitId: unit.id,
      clientId: client.id,
      managerId,
      signedDate: signed,
      currency: unit.currency,
      exchangeRate: RATE,
      totalAmount: total,
      downPayment: down,
      status: unit.status === "sold" ? "completed" : "active",
    };
    contractSeq += 1;
    contracts.push(contract);
    const principal = round2(sub2(total, down));
    const rows = buildEqualSchedule(principal, count, fifteenthAfter(signed));
    for (const row of rows) {
      scheduleItems.push({
        id: `sch-${contract.id}-${row.installmentNumber}`,
        contractId: contract.id,
        installmentNumber: row.installmentNumber,
        dueDate: row.dueDate,
        plannedAmount: row.plannedAmount,
        paidAmount: 0,
      });
    }
    const downEq = equivalents(down, contract.currency, RATE);
    payments.push({
      id: `pay-${contract.id}-down`,
      contractId: contract.id,
      unitId: unit.id,
      clientId: client.id,
      paidAt: signed,
      paymentType: unit.status === "sold" ? "full" : "down",
      currency: contract.currency,
      amount: down,
      exchangeRate: RATE,
      amountUsd: downEq.usd,
      amountTjs: downEq.tjs,
      purpose: "Первоначальный взнос",
      status: "posted",
      liquidationReason: null,
      liquidatedBy: null,
      liquidatedAt: null,
      cashTxId: `cash-${contract.id}-down`,
    });

    const contractItems = scheduleItems.filter((item) => item.contractId === contract.id);
    const dueItems = contractItems.filter((item) => item.dueDate <= TODAY);
    let payInstallments = dueItems.length;
    if (unit.status === "installment") {
      payInstallments = random() > 0.45 ? dueItems.length : Math.max(0, dueItems.length - (1 + Math.floor(random() * 3)));
    }
    let cursor = 0;
    for (let i = 0; i < payInstallments; i += 1) {
      const item = contractItems[i];
      if (!item) break;
      const eq = equivalents(item.plannedAmount, contract.currency, RATE);
      payments.push({
        id: `pay-${contract.id}-${item.installmentNumber}`,
        contractId: contract.id,
        unitId: unit.id,
        clientId: client.id,
        paidAt: item.dueDate,
        paymentType: "installment",
        currency: contract.currency,
        amount: item.plannedAmount,
        exchangeRate: RATE,
        amountUsd: eq.usd,
        amountTjs: eq.tjs,
        purpose: `Рассрочка, взнос ${item.installmentNumber}`,
        status: "posted",
        liquidationReason: null,
        liquidatedBy: null,
        liquidatedAt: null,
        cashTxId: `cash-${contract.id}-${item.installmentNumber}`,
      });
      cursor += 1;
    }
    if (unit.status === "sold") {
      for (const item of contractItems) {
        const exists = payments.some((payment) => payment.id === `pay-${contract.id}-${item.installmentNumber}`);
        if (exists) continue;
        const eq = equivalents(item.plannedAmount, contract.currency, RATE);
        payments.push({
          id: `pay-${contract.id}-${item.installmentNumber}`,
          contractId: contract.id,
          unitId: unit.id,
          clientId: client.id,
          paidAt: item.dueDate < TODAY ? item.dueDate : "2026-06-01",
          paymentType: "installment",
          currency: contract.currency,
          amount: item.plannedAmount,
          exchangeRate: RATE,
          amountUsd: eq.usd,
          amountTjs: eq.tjs,
          purpose: `Рассрочка, взнос ${item.installmentNumber}`,
          status: "posted",
          liquidationReason: null,
          liquidatedBy: null,
          liquidatedAt: null,
          cashTxId: `cash-${contract.id}-${item.installmentNumber}`,
        });
      }
    }
    void cursor;
  }

  clients.push({
    id: "cl-dup-b",
    fullName: "Нурматова Фотима Саидовна",
    phone: clients[0]?.phone ?? "+992 90 000 00 00",
    birthDate: "1991-02-02",
    passportSeries: "A 7771002",
    passportIssuedBy: "ОВД Душанбе",
    passportIssuedAt: "2020-01-15",
    inn: "445566778",
    address: "г. Душанбе",
    note: "Совпадает телефон с другой карточкой. Вход в ЛК заблокирован до разведения номеров.",
    portalActive: false,
  });

  if (payments[3]) {
    payments[3] = {
      ...payments[3],
      status: "liquidated",
      liquidationReason: "Ошибочно проведён кассиром, клиент платил по другому договору",
      liquidatedBy: "Юсупов Комрон Саидович",
      liquidatedAt: "2026-10-14T11:24:00",
    };
  }

  allocate(scheduleItems, payments);

  const accounts: Account[] = [
    { id: "acc-cash-tjs", name: "Касса офиса продаж, TJS", type: "cash", currency: "TJS", balance: 0, cashierIds: ["emp-cash"] },
    { id: "acc-cash-usd", name: "Касса офиса продаж, USD", type: "cash", currency: "USD", balance: 0, cashierIds: ["emp-cash"] },
    { id: "acc-safe-usd", name: "Сейф директора, USD", type: "safe", currency: "USD", balance: 42000, cashierIds: ["emp-dir"] },
    { id: "acc-bank-tjs", name: "Расчётный счёт, TJS", type: "bank", currency: "TJS", balance: 860000, cashierIds: ["emp-acc"] },
    { id: "acc-acq-tjs", name: "Эквайринг, TJS", type: "acquiring", currency: "TJS", balance: 15420.5, cashierIds: ["emp-cash"] },
  ];

  const categories = [
    { id: "cat-sale", kind: "income" as const, name: "Продажа квартир", parentId: null },
    { id: "cat-reserve", kind: "income" as const, name: "Бронь", parentId: null },
    { id: "cat-loan", kind: "income" as const, name: "Займ учредителя", parentId: null },
    { id: "cat-other-in", kind: "income" as const, name: "Прочие поступления", parentId: null },
    { id: "cat-mat", kind: "expense" as const, name: "Материалы", parentId: null },
    { id: "cat-sub", kind: "expense" as const, name: "Подрядные работы", parentId: null },
    { id: "cat-gear", kind: "expense" as const, name: "Спецтехника", parentId: null },
    { id: "cat-mkt", kind: "expense" as const, name: "Маркетинг", parentId: null },
    { id: "cat-rent", kind: "expense" as const, name: "Аренда офиса", parentId: null },
    { id: "cat-tax", kind: "expense" as const, name: "Налоги", parentId: null },
    { id: "cat-salary", kind: "expense" as const, name: "Зарплата", parentId: null },
    { id: "cat-house", kind: "expense" as const, name: "Обслуживание дома", parentId: null },
  ];

  const counterparties: Counterparty[] = [
    { id: "cp-beton", name: "ООО «Душанбе-Бетон»", inn: "020012345", contact: "Азизов Фаррух", phone: "+992 92 100 20 01", specialty: "Бетон и раствор" },
    { id: "cp-arm", name: "ООО «Сталь-Согд»", inn: "020054321", contact: "Камолов Джамшед", phone: "+992 92 100 20 02", specialty: "Арматура" },
    { id: "cp-brick", name: "ИП Рахимов", inn: "020098877", contact: "Рахимов Шерзод", phone: "+992 92 100 20 03", specialty: "Кирпич" },
    { id: "cp-brig", name: "Бригада «Каркас»", inn: "020011223", contact: "Одинаев Алишер", phone: "+992 92 100 20 04", specialty: "Монолитные работы" },
    { id: "cp-crane", name: "ООО «Спецтех-Сервис»", inn: "020066554", contact: "Бобоева Саодат", phone: "+992 92 100 20 05", specialty: "Аренда крана" },
  ];

  const cashTx: CashTransaction[] = [];
  const balances = new Map(accounts.map((account) => [account.id, account.balance]));
  let cashSeq = 1;

  function pushCash(partial: Omit<CashTransaction, "number" | "balanceAfter" | "status" | "liquidationReason" | "liquidatedBy"> & { status?: CashTransaction["status"]; liquidationReason?: string | null; liquidatedBy?: string | null }) {
    const account = accounts.find((item) => item.id === partial.accountId);
    if (!account) return;
    const current = balances.get(account.id) ?? 0;
    const next = partial.status === "liquidated" ? current : partial.type === "expense" ? round2(current - partial.amount) : round2(current + partial.amount);
    if (partial.status !== "liquidated") balances.set(account.id, next);
    cashTx.push({
      ...partial,
      number: `КО-${String(cashSeq).padStart(4, "0")}`,
      balanceAfter: partial.status === "liquidated" ? current : next,
      status: partial.status ?? "posted",
      liquidationReason: partial.liquidationReason ?? null,
      liquidatedBy: partial.liquidatedBy ?? null,
    });
    cashSeq += 1;
  }

  for (const payment of payments) {
    const accountId = payment.currency === "USD" ? "acc-cash-usd" : "acc-cash-tjs";
    pushCash({
      id: payment.cashTxId ?? `cash-${payment.id}`,
      txDate: payment.paidAt,
      type: "income",
      accountId,
      counterAccountId: null,
      projectId: units.find((unit) => unit.id === payment.unitId)?.projectId ?? null,
      categoryId: "cat-sale",
      contractId: payment.contractId,
      counterpartyId: null,
      currency: payment.currency,
      amount: payment.amount,
      exchangeRate: payment.exchangeRate,
      amountUsd: payment.amountUsd,
      amountTjs: payment.amountTjs,
      purpose: payment.purpose,
      paymentId: payment.id,
      status: payment.status,
      liquidationReason: payment.liquidationReason,
      liquidatedBy: payment.liquidatedBy,
    });
  }

  pushCash({
    id: "cash-exp-crane",
    txDate: "2026-10-09",
    type: "expense",
    accountId: "acc-cash-usd",
    counterAccountId: null,
    projectId: "prj-park",
    categoryId: "cat-gear",
    contractId: null,
    counterpartyId: "cp-crane",
    currency: "USD",
    amount: 1800,
    exchangeRate: RATE,
    amountUsd: 1800,
    amountTjs: mul2(1800, RATE),
    purpose: "Аренда башенного крана, октябрь",
    paymentId: null,
  });
  pushCash({
    id: "cash-exp-office",
    txDate: "2026-10-01",
    type: "expense",
    accountId: "acc-bank-tjs",
    counterAccountId: null,
    projectId: null,
    categoryId: "cat-rent",
    contractId: null,
    counterpartyId: null,
    currency: "TJS",
    amount: 7500,
    exchangeRate: RATE,
    amountUsd: round2(7500 / RATE),
    amountTjs: 7500,
    purpose: "Аренда офиса продаж",
    paymentId: null,
  });
  pushCash({
    id: "cash-exp-house",
    txDate: "2026-10-05",
    type: "expense",
    accountId: "acc-bank-tjs",
    counterAccountId: null,
    projectId: "prj-example",
    categoryId: "cat-house",
    contractId: null,
    counterpartyId: null,
    currency: "TJS",
    amount: 18640,
    exchangeRate: RATE,
    amountUsd: round2(18640 / RATE),
    amountTjs: 18640,
    purpose: "Обслуживание ЖК Пример за сентябрь",
    paymentId: null,
  });
  pushCash({
    id: "cash-loan",
    txDate: "2026-09-15",
    type: "income",
    accountId: "acc-safe-usd",
    counterAccountId: null,
    projectId: null,
    categoryId: "cat-loan",
    contractId: null,
    counterpartyId: null,
    currency: "USD",
    amount: 20000,
    exchangeRate: RATE,
    amountUsd: 20000,
    amountTjs: mul2(20000, RATE),
    purpose: "Займ учредителя на закуп арматуры",
    paymentId: null,
  });

  for (const account of accounts) account.balance = balances.get(account.id) ?? account.balance;

  const leads: Lead[] = [
    lead("ld-1", "new", 20, "instagram", "prj-park", "2 ком.", 70000, "emp-m1", "2026-10-15", true, "Написала в директ, просит планировку 2-комнатной."),
    lead("ld-2", "new", 21, "call", "prj-sample", "3 ком.", 95000, "emp-m2", "2026-10-15", true, "Входящий звонок с баннера у рынка."),
    lead("ld-3", "progress", 22, "facebook", "prj-park", "1 ком.", 48000, "emp-m1", "2026-10-16", false, "Отправили прайс. Ждёт ответ супруга."),
    lead("ld-4", "progress", 23, "site", "prj-park", "Коммерция", 120000, "emp-m2", "2026-10-17", true, "Интересует первый этаж под аптеку."),
    lead("ld-5", "showing", 24, "banner", "prj-sample", "2 ком.", 80000, "emp-m1", "2026-10-15", false, "Показ назначен на сегодня, 16:00."),
    lead("ld-6", "showing", 25, "instagram", "prj-park", "3 ком.", 110000, "emp-m2", "2026-10-18", false, "Смотрели блок А, этаж 7."),
    lead("ld-7", "reserve", 26, "call", "prj-park", "2 ком.", 76000, "emp-m1", "2026-10-20", false, "Бронь до пятницы, задаток не внесён."),
    lead("ld-8", "reserve", 27, "site", "prj-sample", "1 ком.", 52000, "emp-m2", "2026-10-19", true, "Просит счёт на бронь в сомони."),
    lead("ld-9", "contract", 28, "facebook", "prj-park", "2 ком.", 84000, "emp-m1", null, false, "Договор на согласовании у юриста."),
    lead("ld-10", "lost", 29, "call", "prj-sample", "3 ком.", 90000, "emp-m2", null, false, "Купили в другом ЖК. Причина: срок сдачи."),
    lead("ld-11", "new", 30, "banner", "prj-example", "2 ком.", 0, "emp-m1", "2026-10-21", false, "Спрашивает про сданный дом и квартплату."),
    lead("ld-12", "progress", 31, "instagram", "prj-park", "Пентхаус", 180000, "emp-rop", "2026-10-16", true, "Хочет пентхаус блока А, просит скидку."),
  ];

  const tasks: WorkTask[] = [
    task("tk-1", "Позвонить по просрочке ВД-2026", "installment_call", "overdue", "2026-10-13", "prj-park", "blk-park-a", clients[4]?.phone ?? null, "emp-m1"),
    task("tk-2", "Сверить график кладки блока А", "schedule", "overdue", "2026-10-14", "prj-park", "blk-park-a", null, "emp-for"),
    task("tk-3", "Показ 2-комнатной, ЖК Образец", "reminder", "today", "2026-10-15", "prj-sample", "blk-sample", leads[4]?.phone ?? null, "emp-m1"),
    task("tk-4", "Принять заявку жильца, течь стояка", "housing", "today", "2026-10-15", "prj-example", "blk-example", null, "emp-uk"),
    task("tk-5", "Напоминание о взносе за 3 дня", "installment_call", "tomorrow", "2026-10-16", "prj-park", "blk-park-a", clients[6]?.phone ?? null, "emp-m2"),
    task("tk-6", "Заявка на арматуру 12 мм", "schedule", "tomorrow", "2026-10-16", "prj-park", "blk-park-a", null, "emp-sup"),
    task("tk-7", "Собрать сканы паспортов по новым договорам", "reminder", "week", "2026-10-17", "prj-park", "blk-park-a", null, "emp-rop"),
    task("tk-8", "Проверить остатки цемента", "schedule", "week", "2026-10-18", "prj-sample", "blk-sample", null, "emp-wh"),
    task("tk-9", "Планёрка по блоку Б", "schedule", "next_week", "2026-10-22", "prj-park", "blk-park-b", null, "emp-for"),
    task("tk-10", "Подготовить квитанции ЖКХ за октябрь", "housing", "later", "2026-10-28", "prj-example", "blk-example", null, "emp-uk"),
  ];

  type StageSeed = {
    name: string;
    start: string;
    end: string;
    progress: number;
    delay: number;
    after?: string;
    offset?: number;
    factStart?: string | null;
    factEnd?: string | null;
    note?: string | null;
    cost?: number | null;
  };

  const stages: StageSeed[] = [
    { name: "Проектирование", start: "2025-03-01", end: "2025-05-01", progress: 100, delay: 0, factStart: "2025-03-01", factEnd: "2025-05-01", cost: 90_000 },
    { name: "Котлован", start: "2025-05-01", end: "2025-06-15", progress: 100, delay: 0, after: "Проектирование", offset: 0, factStart: "2025-05-02", factEnd: "2025-06-15", cost: 128_000 },
    { name: "Фундамент", start: "2025-06-15", end: "2025-08-01", progress: 100, delay: 0, after: "Котлован", offset: 0, factStart: "2025-06-16", factEnd: "2025-08-01", cost: 210_000 },
    { name: "Каркас", start: "2025-08-01", end: "2026-02-01", progress: 100, delay: 0, after: "Фундамент", offset: 0, factStart: "2025-08-05", factEnd: "2026-02-25", note: "Гололёд в декабре: монолит простоял две недели", cost: 480_000 },
    { name: "Кладка", start: "2026-02-01", end: "2026-06-01", progress: 78, delay: 24, after: "Каркас", offset: 0, factStart: "2026-02-26", factEnd: null, note: "Ждём облицовочный кирпич: частичная поставка", cost: 260_000 },
    { name: "Кровля", start: "2026-06-01", end: "2026-08-15", progress: 15, delay: 24, after: "Кладка", offset: 0, factStart: "2026-07-10", factEnd: null, note: "Кран делит с фасадом, очередь по утрам", cost: 145_000 },
    { name: "Фасад", start: "2026-07-01", end: "2026-10-15", progress: 0, delay: 0, after: "Кладка", offset: 30, factStart: null, factEnd: null, cost: 190_000 },
    { name: "Инженерные сети", start: "2026-06-15", end: "2026-11-01", progress: 22, delay: 6, after: "Кладка", offset: 14, factStart: "2026-07-20", factEnd: null, cost: 130_000 },
    { name: "Сдача", start: "2026-11-01", end: "2026-12-20", progress: 0, delay: 24, after: "Инженерные сети", offset: 0, factStart: null, factEnd: null, cost: 40_000 },
  ];

  const construction: ConstructionTask[] = [];
  for (const stage of stages) {
    construction.push({
      id: `gantt-park-a-${stage.name}`,
      blockId: "blk-park-a",
      stageName: stage.name,
      plannedStart: stage.start,
      plannedEnd: stage.end,
      progressPct: stage.progress,
      delayDays: stage.delay,
      responsibleId: "emp-for",
      factStart: stage.factStart ?? null,
      factEnd: stage.factEnd ?? null,
      afterId: stage.after ? `gantt-park-a-${stage.after}` : null,
      offsetDays: stage.offset ?? 0,
      note: stage.note ?? null,
      costTjs: stage.cost ?? null,
    });
  }
  const early: StageSeed[] = [
    { name: "Проектирование", start: "2026-01-10", end: "2026-04-01", progress: 100, delay: 0, factStart: "2026-01-10", factEnd: "2026-04-01", cost: 70_000 },
    { name: "Котлован", start: "2026-04-01", end: "2026-06-20", progress: 100, delay: 0, after: "Проектирование", offset: 0, factStart: "2026-04-01", factEnd: "2026-06-20", cost: 95_000 },
    { name: "Фундамент", start: "2026-06-20", end: "2026-09-15", progress: 0, delay: 0, after: "Котлован", offset: 0, factStart: null, factEnd: null, cost: 160_000 },
    { name: "Каркас", start: "2026-09-15", end: "2027-03-01", progress: 0, delay: 0, after: "Фундамент", offset: 0, factStart: null, factEnd: null, cost: 380_000 },
    { name: "Кладка", start: "2027-03-01", end: "2027-06-01", progress: 0, delay: 0, after: "Каркас", offset: 0, factStart: null, factEnd: null, cost: 210_000 },
    { name: "Кровля", start: "2027-05-01", end: "2027-07-01", progress: 0, delay: 0, after: "Кладка", offset: -30, factStart: null, factEnd: null, cost: 120_000 },
    { name: "Фасад", start: "2027-06-01", end: "2027-08-01", progress: 0, delay: 0, after: "Кладка", offset: 0, factStart: null, factEnd: null, cost: 150_000 },
    { name: "Инженерные сети", start: "2027-04-01", end: "2027-08-01", progress: 0, delay: 0, after: "Каркас", offset: 15, factStart: null, factEnd: null, cost: 110_000 },
    { name: "Сдача", start: "2027-08-01", end: "2027-08-15", progress: 0, delay: 0, after: "Инженерные сети", offset: 0, factStart: null, factEnd: null, cost: 30_000 },
  ];
  const earlyFacts: Record<string, { start: string; end: string | null; progress: number; note?: string }> = {
    Фундамент: { start: "2026-06-20", end: null, progress: 64, note: "Плиту заливали в два захода: подача бетона по часам" },
  };
  const earlyParkBFacts: Record<string, { start: string; end: string | null; progress: number; note?: string }> = {
    Фундамент: { start: "2026-06-20", end: null, progress: 40 },
  };
  for (const stage of early) {
    const core = stage.name === "Проектирование" || stage.name === "Котлован";
    const sample = earlyFacts[stage.name];
    const parkB = earlyParkBFacts[stage.name];
    construction.push({
      id: `gantt-sample-${stage.name}`,
      blockId: "blk-sample",
      stageName: stage.name,
      plannedStart: stage.start,
      plannedEnd: stage.end,
      progressPct: sample ? sample.progress : stage.progress,
      delayDays: 0,
      responsibleId: "emp-for",
      factStart: sample ? sample.start : core ? stage.factStart ?? null : null,
      factEnd: sample ? sample.end : core ? stage.factEnd ?? null : null,
      afterId: stage.after ? `gantt-sample-${stage.after}` : null,
      offsetDays: stage.offset ?? 0,
      note: sample?.note ?? null,
      costTjs: stage.cost ?? null,
    });
    construction.push({
      id: `gantt-park-b-${stage.name}`,
      blockId: "blk-park-b",
      stageName: stage.name,
      plannedStart: stage.start,
      plannedEnd: stage.end,
      progressPct: parkB ? parkB.progress : core ? 100 : stage.progress,
      delayDays: 0,
      responsibleId: "emp-for",
      factStart: parkB ? parkB.start : core ? stage.factStart ?? null : null,
      factEnd: parkB ? parkB.end : core ? stage.factEnd ?? null : null,
      afterId: stage.after ? `gantt-park-b-${stage.after}` : null,
      offsetDays: stage.offset ?? 0,
      note: parkB?.note ?? null,
      costTjs: stage.cost ?? null,
    });
  }
  for (const stage of stages) {
    construction.push({
      id: `gantt-example-${stage.name}`,
      blockId: "blk-example",
      stageName: stage.name,
      plannedStart: "2025-01-01",
      plannedEnd: "2026-05-30",
      progressPct: 100,
      delayDays: 0,
      responsibleId: "emp-uk",
      factStart: "2025-01-01",
      factEnd: "2026-05-30",
      afterId: null,
      offsetDays: 0,
      note: null,
      costTjs: null,
    });
  }

  const invoices: SupplierInvoice[] = [
    invoice("inv-1", "2026-09-28", "prj-park", "СЧ-441", "cp-arm", "debt", "USD", "Арматура на каркас блока А", [
      { material: "Арматура 12 мм", unit: "т", quantity: 12, price: 780, currency: "USD" },
      { material: "Арматура 16 мм", unit: "т", quantity: 6, price: 820, currency: "USD" },
    ]),
    invoice("inv-2", "2026-10-02", "prj-park", "Накл-88", "cp-beton", "paid", "TJS", "Бетон М300, плита перекрытия", [
      { material: "Бетон М300", unit: "м³", quantity: 80, price: 820, currency: "TJS" },
      { material: "Песок", unit: "м³", quantity: 24, price: 180, currency: "TJS" },
    ]),
    invoice("inv-3", "2026-10-11", "prj-sample", "КР-19", "cp-brick", "debt", "TJS", "Кирпич на кладку", [
      { material: "Кирпич облицовочный", unit: "шт", quantity: 18000, price: 3, currency: "TJS" },
    ]),
  ];

  const requisitions: Requisition[] = [
    {
      id: "req-1",
      number: "ЗС-014",
      date: "2026-10-13",
      type: "writeoff",
      fromProjectId: "prj-park",
      toLabel: "Блок А · кладка 5 этаж",
      amountUsd: 2400,
      amountTjs: mul2(2400, RATE),
      createdBy: "Мирзоев Бахтиёр Саидович",
      issuedBy: "Эргашев Рустам Абдуллоевич",
      status: "issued",
      lines: [{ material: "Цемент М400", unit: "мешок", quantity: 120 }],
    },
    {
      id: "req-2",
      number: "ЗС-015",
      date: "2026-10-15",
      type: "purchase",
      fromProjectId: "prj-sample",
      toLabel: "Закупка · котлован",
      amountUsd: 0,
      amountTjs: 22000,
      createdBy: "Мирзоев Бахтиёр Саидович",
      issuedBy: null,
      status: "open",
      lines: [{ material: "Песок", unit: "м³", quantity: 40 }],
    },
    {
      id: "req-3",
      number: "ЗС-016",
      date: "2026-10-08",
      type: "transfer",
      fromProjectId: "prj-park",
      toLabel: "ЖК Образец",
      amountUsd: 900,
      amountTjs: mul2(900, RATE),
      createdBy: "Холматов Фирдавс Рахимович",
      issuedBy: null,
      status: "cancelled",
      lines: [{ material: "Кабель ВВГ 3×2.5", unit: "м", quantity: 200 }],
    },
  ];

  const stocks: Stock[] = [
    stock("st-1", "prj-park", "Арматура 12 мм", "т", 8.4, 780),
    stock("st-2", "prj-park", "Арматура 16 мм", "т", 4.1, 820),
    stock("st-3", "prj-park", "Цемент М400", "мешок", 340, round2(8.2)),
    stock("st-4", "prj-park", "Песок", "м³", 46, round2(16.6)),
    stock("st-5", "prj-sample", "Кирпич облицовочный", "шт", 18000, round2(3 / RATE)),
    stock("st-6", "prj-sample", "Кабель ВВГ 3×2.5", "м", 860, 1.15),
    stock("st-7", "prj-park", "Бетон М300", "м³", 12, round2(820 / RATE)),
  ];

  const assets: Asset[] = [
    { id: "as-1", name: "Башенный кран КБ-403", inventoryNo: "ОС-001", molId: "emp-for", location: "ЖК Демо-Парк", projectId: "prj-park", bookValueTjs: 980000, depreciationTjs: 120000 },
    { id: "as-2", name: "Комплект опалубки", inventoryNo: "ОС-014", molId: "emp-for", location: "ЖК Образец", projectId: "prj-sample", bookValueTjs: 240000, depreciationTjs: 36000 },
    { id: "as-3", name: "Леса рамные", inventoryNo: "ОС-022", molId: "emp-wh", location: "Склад базы", projectId: null, bookValueTjs: 86000, depreciationTjs: 14000 },
    { id: "as-4", name: "Ноутбуки офиса продаж, 6 шт.", inventoryNo: "ОС-101", molId: "emp-rop", location: "Офис продаж", projectId: null, bookValueTjs: 42000, depreciationTjs: 8000 },
  ];

  const payroll: PayrollRow[] = employees.map((employee) => ({
    id: `payr-${employee.id}`,
    employeeId: employee.id,
    period: "2026-10",
    baseSalary: employee.salaryTjs,
    bonus: employee.salesPercent > 0 ? round2(employee.salaryTjs * 0.18) : 0,
    advance: round2(employee.salaryTjs * 0.4),
    deduction: 0,
    paid: false,
  }));

  const housingCharges: HousingCharge[] = [];
  const exampleUnits = units.filter((unit) => unit.blockId === "blk-example" && unit.category !== "parking");
  const months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"];
  exampleUnits.forEach((unit, unitIndex) => {
    months.forEach((period, monthIndex) => {
      const charged = mul2(unit.areaSqm, 3.4);
      const paid = monthIndex < 8 || (monthIndex === 8 && unitIndex % 4 !== 0) ? charged : monthIndex === 9 && unitIndex % 3 === 0 ? round2(charged / 2) : 0;
      housingCharges.push({
        id: `h-${unit.id}-${period}`,
        unitId: unit.id,
        period,
        areaSqm: unit.areaSqm,
        tariffPerSqm: 3.4,
        charged,
        paid,
      });
    });
  });

  const housingUnit = exampleUnits[0];
  const housingRequests = housingUnit
    ? [
        { id: "hr-1", unitId: housingUnit.id, at: "2026-10-14T09:40:00", author: clients.find((client) => client.id === `cl-${housingUnit.id}`)?.fullName ?? "Собственник", phone: clients.find((client) => client.id === `cl-${housingUnit.id}`)?.phone ?? "", text: "Течь стояка в санузле", status: "open" as const },
        { id: "hr-2", unitId: exampleUnits[1]?.id ?? housingUnit.id, at: "2026-10-11T18:05:00", author: "Собственник", phone: "+992 90 555 10 10", text: "Не закрывается доводчик подъезда", status: "open" as const },
        { id: "hr-3", unitId: exampleUnits[2]?.id ?? housingUnit.id, at: "2026-09-30T12:12:00", author: "Собственник", phone: "+992 90 555 10 11", text: "Замена лампы на лестничной клетке", status: "done" as const },
      ]
    : [];

  const rules = [
    { id: "rule-pay", eventType: "payment_liquidated" as const, thresholdUsd: null, notifyInApp: true, notifyWhatsapp: true, notifyTelegram: true, active: true },
    { id: "rule-cash", eventType: "cash_order_liquidated" as const, thresholdUsd: null, notifyInApp: true, notifyWhatsapp: true, notifyTelegram: true, active: true },
    { id: "rule-exp", eventType: "large_expense" as const, thresholdUsd: 1000, notifyInApp: true, notifyWhatsapp: true, notifyTelegram: false, active: true },
    { id: "rule-inc", eventType: "large_income" as const, thresholdUsd: 5000, notifyInApp: true, notifyWhatsapp: false, notifyTelegram: true, active: true },
    { id: "rule-due", eventType: "installment_overdue" as const, thresholdUsd: null, notifyInApp: true, notifyWhatsapp: true, notifyTelegram: false, active: true },
  ];

  const smsTemplates = [
    { id: "sms-1", name: "Напоминание за 3 дня", channel: "sms" as const, body: "{client_name}, взнос {amount} по договору {contract_num} до {due_date}. Кабинет: {lk_url}" },
    { id: "sms-2", name: "Просрочка", channel: "whatsapp" as const, body: "{client_name}, по договору {contract_num} просрочено {amount}. Оплатить можно в офисе или через {lk_url}" },
    { id: "sms-3", name: "Подтверждение оплаты", channel: "sms" as const, body: "Samad: принят платёж {amount} по договору {contract_num}. Спасибо." },
    { id: "sms-4", name: "Приглашение в кабинет", channel: "whatsapp" as const, body: "{client_name}, ваш кабинет покупателя: {lk_url}" },
  ];

  const notifications: AppNotification[] = [
    { id: "nt-1", at: "2026-10-14T11:24:00", author: "Юсупов Комрон Саидович", title: "Ликвидирован платёж", body: "Платёж отменён. Причина: ошибочно проведён кассиром.", href: "/app/income", critical: true, rule: true, read: false },
    { id: "nt-2", at: "2026-10-09T16:10:00", author: "Система", title: "Крупный расход", body: "Аренда крана 1 800,00 $ превышает порог 1 000 $.", href: "/app/cashbox", critical: true, rule: true, read: false },
    { id: "nt-3", at: "2026-10-15T08:00:00", author: "Система", title: "Новые просрочки по рассрочке", body: "Есть договоры с отклонением от графика. Откройте дебиторку.", href: "/app/debts", critical: true, rule: true, read: false },
    { id: "nt-4", at: "2026-10-15T09:05:00", author: "Мирзоев Бахтиёр Саидович", title: "Заявка на склад", body: "ЗС-015 ждёт снабжение: песок на котлован ЖК Образец.", href: "/app/requisitions", critical: false, rule: false, read: false },
    { id: "nt-5", at: "2026-10-12T13:40:00", author: "Каримова Мадина Шерзодовна", title: "График блока А проверен", body: "Прораб подтвердил ход стройки. Отставание +24 дня.", href: "/app/schedule", critical: false, rule: false, read: true },
  ];

  const audit = [
    { id: "au-1", at: "2026-10-14T11:24:00", actor: "Юсупов Комрон Саидович", action: "liquidate_payment", entity: "payment", entityId: payments[3]?.id ?? "pay", reason: "Ошибочно проведён кассиром, клиент платил по другому договору" },
  ];

  const portalSessions = clients
    .filter((client) => client.portalActive)
    .slice(0, 6)
    .map((client, index) => ({
      clientId: client.id,
      lastSeen: `2026-10-${String(10 + index).padStart(2, "0")}T19:20:00`,
      devices: index === 0 ? 2 : 1,
    }));

  const paradise = paradiseHallExample();
  const modules: Record<string, boolean> = {};
  for (const item of MODULES) modules[item.key] = true;

  return {
    today: TODAY,
    role: "director",
    sessionUserId: "usr-dir",
    portalClientId: null,
    tenant: {
      id: "ten-demo",
      name: "Samad Демо",
      inn: "020000001",
      city: "Душанбе",
      baseCurrency: "TJS",
      secondaryCurrency: "USD",
      tariffPerUnit: 70,
      minAnnualFee: 9900,
      status: "active",
    },
    modules,
    projects: [...projects, paradise.project],
    blocks: [...blocks, ...paradise.blocks],
    units: [...units, ...paradise.units],
    employees,
    users,
    clients,
    leads,
    contracts,
    scheduleItems,
    payments,
    accounts,
    categories,
    counterparties,
    cashTx,
    rates: [
      { id: "fx-1", effectiveFrom: "2026-07-01T09:00:00", buyUsdToTjs: 10.72, sellTjsToUsd: 0.0916, createdBy: "buh@samad.demo" },
      { id: "fx-2", effectiveFrom: "2026-08-15T09:00:00", buyUsdToTjs: 10.78, sellTjsToUsd: 0.0912, createdBy: "buh@samad.demo" },
      { id: "fx-3", effectiveFrom: "2026-09-20T09:00:00", buyUsdToTjs: 10.81, sellTjsToUsd: 0.091, createdBy: "director@samad.demo" },
      { id: "fx-4", effectiveFrom: "2026-10-10T09:30:00", buyUsdToTjs: RATE, sellTjsToUsd: 0.0909, createdBy: "buh@samad.demo" },
    ],
    stocks,
    invoices,
    requisitions,
    tasks,
    notifications,
    construction,
    assets,
    payroll,
    housingCharges,
    housingRequests,
    rules,
    smsTemplates,
    audit,
    portalSessions,
  };
}

function fifteenthAfter(signed: string) {
  const fifteenth = `${signed.slice(0, 8)}15`;
  return signed.slice(8, 10) < "15" ? fifteenth : addMonths(fifteenth, 1);
}

function addMonthsSigned(index: number) {
  const month = (index % 8) + 1;
  return `2026-${String(month).padStart(2, "0")}-12`;
}

export function allocate<
  I extends Pick<ScheduleItem, "contractId" | "plannedAmount" | "paidAmount">,
  P extends Pick<ClientPayment, "contractId" | "status" | "paymentType" | "paidAt" | "amount">,
>(items: I[], payments: P[]) {
  const byContract = new Map<string, I[]>();
  for (const item of items) {
    const list = byContract.get(item.contractId) ?? [];
    list.push(item);
    byContract.set(item.contractId, list);
  }
  for (const list of byContract.values()) {
    for (const item of list) item.paidAmount = 0;
    // The down payment is already excluded from the schedule principal; every other posted payment fills it.
    const posted = payments
      .filter((payment) => payment.contractId && payment.status === "posted" && payment.paymentType !== "down" && payment.contractId === list[0]?.contractId)
      .sort((a, b) => a.paidAt.localeCompare(b.paidAt));
    for (const payment of posted) {
      let left = payment.amount;
      for (const item of list) {
        const gap = round2(sub2(item.plannedAmount, item.paidAmount));
        if (gap <= 0 || left <= 0) continue;
        const take = Math.min(gap, left);
        item.paidAmount = add2(item.paidAmount, take);
        left = round2(sub2(left, take));
      }
    }
  }
}

function lead(
  id: string,
  stage: Lead["stage"],
  personIndex: number,
  source: Lead["source"],
  projectId: string,
  roomsLabel: string,
  budget: number,
  managerId: string,
  nextFollowupAt: string | null,
  waiting: boolean,
  text: string,
): Lead {
  const who = person(personIndex);
  return {
    id,
    stage,
    clientName: who.fullName,
    phone: who.phone,
    source,
    projectId,
    roomsLabel,
    budget,
    budgetCurrency: "USD",
    managerId,
    nextFollowupAt,
    waiting,
    notes: [{ at: "2026-10-12T10:00:00", author: "Менеджер", text }],
  };
}

function task(
  id: string,
  title: string,
  category: WorkTask["category"],
  bucket: WorkTask["bucket"],
  dueDate: string,
  projectId: string,
  blockId: string,
  phone: string | null,
  assigneeId: string,
): WorkTask {
  return { id, title, category, bucket, dueDate, done: false, projectId, blockId, phone, assigneeId, mine: assigneeId === "emp-m1" || assigneeId === "emp-dir" };
}

function invoice(
  id: string,
  date: string,
  projectId: string,
  supplierDoc: string,
  counterpartyId: string,
  settlement: SupplierInvoice["settlement"],
  currency: SupplierInvoice["currency"],
  note: string,
  lines: InvoiceLine[],
): SupplierInvoice {
  const amount = lines.reduce((sum, line) => add2(sum, mul2(line.quantity, line.price)), 0);
  const eq = equivalents(amount, currency, RATE);
  return {
    id,
    number: id.toUpperCase(),
    date,
    projectId,
    supplierDoc,
    counterpartyId,
    settlement,
    currency,
    amount,
    exchangeRate: RATE,
    amountUsd: eq.usd,
    amountTjs: eq.tjs,
    note,
    status: "posted",
    lines,
    liquidationReason: null,
  };
}

function stock(id: string, projectId: string, material: string, unit: string, quantity: number, avgPriceUsd: number): Stock {
  return {
    id,
    projectId,
    material,
    unit,
    quantity: round3(quantity),
    avgPriceUsd: round2(avgPriceUsd),
    avgPriceTjs: mul2(avgPriceUsd, RATE),
  };
}

export function reallocate(state: DemoState): DemoState {
  allocate(state.scheduleItems, state.payments);
  return state;
}

export function rateOn(state: DemoState): number {
  return rateOnAt(state, state.today);
}

/** Rate in effect on a document date; a document dated before the first quote uses the default rate. */
export function rateOnAt(state: DemoState, date: string): number {
  return quotesOnAt(state, date).buy;
}

/** Both office quotes in effect on a date: buy prices USD→TJS, sell prices what the client gets in dollars. */
export function quotesOnAt(state: DemoState, date: string): { buy: number; sell: number } {
  const day = date.slice(0, 10);
  // effectiveFrom carries a time of day, so both sides are compared as calendar dates:
  // a quote entered this morning must already apply to a document dated today.
  const quoted = state.rates
    .filter((rate) => rate.effectiveFrom.slice(0, 10) <= day)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
    .at(-1);
  const buy = quoted && quoted.buyUsdToTjs > 0 ? quoted.buyUsdToTjs : RATE;
  return { buy, sell: quoted && quoted.sellTjsToUsd > 0 ? quoted.sellTjsToUsd : sellOf(buy) };
}

export { daysBetween };
