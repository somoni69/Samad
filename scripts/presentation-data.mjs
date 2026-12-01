// Prepares a company for a live presentation: fresh dates and buyers for the units that are marked sold.
//
//   node --env-file=.env scripts/presentation-data.mjs <director e-mail> [--dry-run]
//
// 1. Dates: every business date of the company (cash, payments, contracts, schedules, leads, tasks, requisitions,
//    invoices) moves forward so the last cash order falls on today. Nothing moves when the data is already current.
// 2. Sales: in every project of the company, units with price 0 get a price, and every unit marked sold or in
//    installments that has no contract gets a buyer, a contract, a schedule, payments and cash orders.
//    About one installment contract in six is one to three instalments behind, so the debtors list is not empty.
//    Units that already have a contract are left alone, so a second run adds nothing.
//
// Everything runs in one transaction: a failure leaves the database as it was. Take a backup first (pnpm backup).
// Works on any database DATABASE_URL points at, including production: check that variable before running.
import { createRequire } from "node:module";
import { join } from "node:path";
import { ROOT } from "./backup-lib.mjs";

const { PrismaClient } = createRequire(join(ROOT, "packages/db/package.json"))("@prisma/client");

const email = process.argv[2];
const dryRun = process.argv.includes("--dry-run");
if (!email || email.startsWith("--")) {
  console.error("Usage: node --env-file=.env scripts/presentation-data.mjs <director e-mail> [--dry-run]");
  process.exit(1);
}

const pad = (n, w = 2) => String(n).padStart(w, "0");
const isoOf = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const now = new Date();
const TODAY = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const addDays = (s, n) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return isoOf(d); };
const addMonths = (s, n) => {
  const d = new Date(s + "T00:00:00Z");
  return isoOf(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, Math.min(d.getUTCDate(), 28))));
};
const daysBetween = (a, b) => Math.round((new Date(b + "T00:00:00Z") - new Date(a + "T00:00:00Z")) / 86400000);

let seed = 20261201;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (list) => list[Math.floor(rnd() * list.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const r2 = (x) => Math.round(x * 100) / 100;

const male = ["Фаррух", "Джамшед", "Шерзод", "Бахром", "Сухроб", "Фирдавс", "Умед", "Рустам", "Далер", "Парвиз", "Илхом", "Комрон", "Азиз", "Хуршед", "Манучехр", "Бехруз", "Шахром", "Абдулло"];
const female = ["Нигора", "Саодат", "Мадина", "Зарина", "Шахло", "Гулнора", "Дилноза", "Малика", "Фарзона", "Сабина", "Мехрангез", "Нилуфар", "Тахмина", "Лола"];
const surnames = ["Азизов", "Каримов", "Рахимов", "Саидов", "Юсупов", "Холматов", "Мирзоев", "Шарипов", "Назаров", "Иброхимов", "Олимов", "Султонов", "Хасанов", "Камолов", "Давлатов", "Сафаров", "Ниёзов", "Бобоев", "Расулов", "Шукуров", "Эргашев", "Махмудов"];
const fathers = ["Абдулло", "Рахим", "Карим", "Саид", "Юсуф", "Шерзод", "Махмуд", "Хасан", "Олим", "Назар"];
const cities = ["г. Худжанд", "г. Худжанд", "г. Худжанд", "г. Душанбе", "г. Бустон", "г. Истаравшан", "г. Гулистон"];
const ovd = { "г. Худжанд": "ОВД Худжанд", "г. Душанбе": "ОВД Сино г. Душанбе", "г. Бустон": "ОВД Бустон", "г. Истаравшан": "ОВД Истаравшан", "г. Гулистон": "ОВД Гулистон" };

const prisma = new PrismaClient();

async function shiftDates(tx, tenantId) {
  const [{ last }] = await tx.$queryRawUnsafe(`SELECT max("txDate") AS last FROM "CashTransaction" WHERE "tenantId"=$1`, tenantId);
  const days = last ? daysBetween(last.slice(0, 10), TODAY) : 0;
  if (days <= 0) return 0;
  const sh = (col) => `CASE WHEN ${col} ~ '^\\d{4}-\\d{2}-\\d{2}' THEN to_char(left(${col},10)::date + ${days}, 'YYYY-MM-DD') || substr(${col}, 11) ELSE ${col} END`;
  const statements = [
    `UPDATE "CashTransaction" SET "txDate"=${sh('"txDate"')} WHERE "tenantId"=$1`,
    `UPDATE "ClientPayment" SET "paidAt"=${sh('"paidAt"')}, "liquidatedAt"=${sh('"liquidatedAt"')} WHERE "tenantId"=$1`,
    `UPDATE "Contract" SET "signedDate"=${sh('"signedDate"')} WHERE "tenantId"=$1`,
    `UPDATE "PaymentScheduleItem" s SET "dueDate"=${sh('s."dueDate"')} FROM "Contract" c WHERE c.id=s."contractId" AND c."tenantId"=$1`,
    `UPDATE "Lead" SET "nextFollowupAt"=${sh('"nextFollowupAt"')} WHERE "tenantId"=$1`,
    `UPDATE "LeadNote" n SET "at"=${sh('n."at"')} FROM "Lead" l WHERE l.id=n."leadId" AND l."tenantId"=$1`,
    `UPDATE "WorkTask" SET "dueDate"=${sh('"dueDate"')} WHERE "tenantId"=$1`,
    `UPDATE "Requisition" SET "date"=${sh('"date"')} WHERE "tenantId"=$1`,
    `UPDATE "SupplierInvoice" SET "date"=${sh('"date"')} WHERE "tenantId"=$1`,
    `UPDATE "PortalSession" p SET "lastSeen"=${sh('p."lastSeen"')} FROM "Client" c WHERE c.id=p."clientId" AND c."tenantId"=$1`,
    `UPDATE "Block" b SET "lastVerifiedAt"=${sh('b."lastVerifiedAt"')} FROM "Project" p WHERE p.id=b."projectId" AND p."tenantId"=$1`,
  ];
  for (const statement of statements) await tx.$executeRawUnsafe(statement, tenantId);
  return days;
}

async function addSales(tx, tenantId) {
  const projects = await tx.project.findMany({ where: { tenantId }, select: { id: true } });
  const projectIds = projects.map((p) => p.id);
  const blocks = await tx.block.findMany({ where: { projectId: { in: projectIds } }, select: { id: true, name: true } });
  const blockName = new Map(blocks.map((b) => [b.id, b.name]));
  const units = await tx.unit.findMany({ where: { projectId: { in: projectIds } }, orderBy: { id: "asc" } });
  const contracted = new Set((await tx.contract.findMany({ where: { tenantId }, select: { unitId: true } })).map((c) => c.unitId));

  const account = await tx.account.findFirst({ where: { tenantId, type: "cash", currency: "USD" } });
  const category = await tx.cashCategory.findFirst({ where: { tenantId, kind: "income", name: { contains: "продаж", mode: "insensitive" } } })
    ?? await tx.cashCategory.findFirst({ where: { tenantId, kind: "income" } });
  const managers = (await tx.employee.findMany({ where: { tenantId }, select: { id: true, position: true } }));
  const managerIds = managers.filter((m) => /менеджер/i.test(m.position)).map((m) => m.id);
  if (!managerIds.length) managerIds.push(managers[0].id);
  if (!account || !category) throw new Error("The company needs a USD cash account and an income category");
  const rates = await tx.exchangeRate.findMany({ where: { tenantId }, orderBy: { effectiveFrom: "asc" } });
  const rateOn = (date) => Number(rates.filter((r) => r.effectiveFrom.slice(0, 10) <= date).at(-1)?.buyUsdToTjs ?? rates[0]?.buyUsdToTjs ?? 10.85);

  // Prices for units that have none.
  const priced = [];
  for (const u of units) {
    if (Number(u.pricePerSqm) > 0) continue;
    const blockIndex = [...blockName.keys()].indexOf(u.blockId);
    const price = u.category === "penthouse" ? 1250 : 820 + (blockIndex % 6) * 15 + u.floor * 6 + int(-10, 10);
    u.pricePerSqm = price;
    priced.push(`('${u.id.replace(/'/g, "''")}', ${price})`);
  }
  for (let i = 0; i < priced.length; i += 500) {
    await tx.$executeRawUnsafe(`UPDATE "Unit" u SET "pricePerSqm"=v.p FROM (VALUES ${priced.slice(i, i + 500).join(",")}) AS v(id, p) WHERE u.id=v.id`);
  }

  const sold = units.filter((u) => (u.status === "sold" || u.status === "installment") && !contracted.has(u.id));
  const start = new Date(addDays(TODAY, -325) + "T00:00:00Z").getTime();
  const end = new Date(addDays(TODAY, -1) + "T00:00:00Z").getTime();
  for (const u of sold) u.signed = isoOf(new Date(start + Math.pow(rnd(), 0.75) * (end - start)));
  sold.sort((a, b) => (a.signed < b.signed ? -1 : a.signed > b.signed ? 1 : a.id < b.id ? -1 : 1));

  const year = TODAY.slice(0, 4);
  const usedNumbers = new Set((await tx.contract.findMany({ where: { tenantId }, select: { number: true } })).map((c) => c.number));
  let contractSeq = 0;
  const nextContract = () => { let n; do n = `ВД-${year}-${pad(++contractSeq, 3)}`; while (usedNumbers.has(n)); return n; };
  const phones = new Set((await tx.client.findMany({ where: { tenantId }, select: { phone: true } })).map((c) => c.phone));

  const clients = [], contracts = [], schedule = [], payments = [];
  for (const u of sold) {
    const woman = rnd() < 0.35;
    const sur = pick(surnames), father = pick(fathers);
    let phone;
    do phone = `+992 ${pick(["90", "91", "92", "93", "98", "55", "88"])} ${int(100, 999)} ${pad(int(0, 99))} ${pad(int(0, 99))}`; while (phones.has(phone));
    phones.add(phone);
    const city = pick(cities);
    const clientId = `cl-${u.id}`, contractId = `ct-${u.id}`;
    clients.push({
      id: clientId, tenantId, phone, address: city, note: "", portalActive: rnd() < 0.6,
      fullName: `${woman ? sur + "а" : sur} ${woman ? pick(female) : pick(male)} ${father + (father.endsWith("о") ? (woman ? "евна" : "евич") : (woman ? "овна" : "ович"))}`,
      birthDate: `${int(1968, 1999)}-${pad(int(1, 12))}-${pad(int(1, 28))}`,
      passportSeries: `A ${int(4000000, 4999999)}`, passportIssuedBy: ovd[city],
      passportIssuedAt: `${int(2016, 2024)}-${pad(int(1, 12))}-${pad(int(1, 28))}`, inn: String(int(100000000, 999999999)),
    });
    const total = r2(Number(u.areaSqm) * Number(u.pricePerSqm));
    const base = { id: contractId, tenantId, number: nextContract(), unitId: u.id, clientId, managerId: pick(managerIds), signedDate: u.signed, currency: "USD", exchangeRate: rateOn(u.signed), totalAmount: total };
    const pay = (suffix, date, paymentType, purpose, amount) => payments.push({ suffix, contractId, unitId: u.id, clientId, projectId: u.projectId, date, paymentType, purpose, amount });
    if (u.status === "sold") {
      contracts.push({ ...base, downPayment: total, status: "completed" });
      pay("full", u.signed, "full", "Первоначальный взнос", total);
      continue;
    }
    const down = r2(total * pick([0.2, 0.25, 0.3, 0.3, 0.4, 0.5]));
    const count = pick([12, 12, 18, 24, 24, 36]);
    const each = r2((total - down) / count);
    const behind = rnd() < 0.18 ? int(1, 3) : 0;
    contracts.push({ ...base, downPayment: down, status: "active" });
    pay("down", u.signed, "down", "Первоначальный взнос", down);
    const items = Array.from({ length: count }, (_, k) => ({ i: k + 1, due: addMonths(u.signed, k + 1), planned: k + 1 === count ? r2(total - down - each * (count - 1)) : each, paid: 0 }));
    const due = items.filter((it) => it.due <= TODAY);
    for (const it of due.slice(0, Math.max(0, due.length - behind))) {
      it.paid = it.planned;
      let paidAt = addDays(it.due, int(-3, 2));
      if (paidAt > TODAY) paidAt = TODAY;
      if (paidAt < u.signed) paidAt = u.signed;
      pay(String(it.i), paidAt, "installment", `Рассрочка, взнос ${it.i}`, it.planned);
    }
    for (const it of items) schedule.push({ id: `sch-${contractId}-${it.i}`, contractId, installmentNumber: it.i, dueDate: it.due, plannedAmount: it.planned, paidAmount: it.paid });
  }

  payments.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const usedCash = new Set((await tx.cashTransaction.findMany({ where: { tenantId }, select: { number: true } })).map((c) => c.number));
  let cashSeq = 0, cashSum = 0;
  const nextCash = () => { let n; do n = `КО-${pad(++cashSeq, 4)}`; while (usedCash.has(n)); return n; };
  const clientPayments = [], cash = [];
  for (const p of payments) {
    const rate = rateOn(p.date);
    const id = `pay-${p.contractId}-${p.suffix}`;
    const money = { currency: "USD", amount: p.amount, exchangeRate: rate, amountUsd: p.amount, amountTjs: r2(p.amount * rate), purpose: p.purpose, status: "posted" };
    clientPayments.push({ id, tenantId, contractId: p.contractId, unitId: p.unitId, clientId: p.clientId, paidAt: p.date, paymentType: p.paymentType, ...money });
    cashSum = r2(cashSum + p.amount);
    cash.push({ id: `cash-${p.contractId}-${p.suffix}`, tenantId, number: nextCash(), txDate: p.date, type: "income", accountId: account.id, projectId: p.projectId, categoryId: category.id, contractId: p.contractId, balanceAfter: 0, paymentId: id, ...money });
  }

  const chunks = async (model, rows) => { for (let i = 0; i < rows.length; i += 500) await tx[model].createMany({ data: rows.slice(i, i + 500) }); };
  await chunks("client", clients);
  await chunks("contract", contracts);
  await chunks("paymentScheduleItem", schedule);
  await chunks("clientPayment", clientPayments);
  await chunks("cashTransaction", cash);
  if (cashSum) await tx.account.update({ where: { id: account.id }, data: { balance: { increment: cashSum } } });
  return { priced: priced.length, contracts: contracts.length, payments: clientPayments.length, cashUsd: cashSum };
}

async function main() {
  const user = await prisma.user.findUnique({ where: { email }, select: { tenantId: true } });
  if (!user) throw new Error(`No user ${email} in this database`);
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { id: true, name: true } });
  const result = await prisma.$transaction(async (tx) => {
    const shiftedDays = await shiftDates(tx, tenant.id);
    const sales = await addSales(tx, tenant.id);
    if (dryRun) throw Object.assign(new Error("dry run"), { result: { shiftedDays, ...sales } });
    return { shiftedDays, ...sales };
  }, { timeout: 600000, maxWait: 60000 }).catch((error) => {
    if (error.result) return { dryRun: true, ...error.result };
    throw error;
  });
  console.log(JSON.stringify({ tenant: tenant.name, today: TODAY, ...result }));
}

main().catch((error) => { console.error(error.message ?? error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
