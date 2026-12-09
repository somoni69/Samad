/**
 * Демо-компания для презентаций: «Samad Демо» (id `ten-demo`), наполненная правдоподобными данными — объекты, шахматка,
 * договоры с графиками и платежами, касса, склад, стройка, ведомость, квартплата, лиды, задачи, уведомления.
 *
 * Данные берутся из того же генератора, что и иллюстрации сайта (`createSampleState`), и сдвигаются во времени так,
 * чтобы «сегодня» генератора стало сегодняшним днём: на главной есть дела на сегодня, свежие платежи и просрочки.
 * Запускайте перед презентацией, чтобы данные снова были свежими.
 *
 * Скрипт трогает только строки компании `ten-demo`: сначала удаляет их, потом пишет заново, всё в одной транзакции.
 * Лицензия компании (если её выдали в /crm/admin) сохраняется. Другие компании не читаются и не меняются.
 *
 * Пароль не хранится в репозитории. DEMO_PASSWORD задаёт новый пароль всем демо-сотрудникам; без него остаются
 * прежние пароли (если компании ещё нет — без DEMO_PASSWORD скрипт откажется). Вход — по почте и паролю: демо-номера
 * телефонов выдуманы, поэтому вход по SMS для демо-сотрудников выключен (phoneKey пустой) и SMS чужим людям не уйдут.
 *
 *   DEMO_PASSWORD=... pnpm --filter @wedom/db demo        (DATABASE_URL — база, куда писать)
 *   DEMO_TODAY=2026-12-15 ...                             «сегодня» для данных, если презентация в другой день
 *   DEMO_TENANT_ID=ten-... pnpm --filter @wedom/db demo   наполнить компанию, созданную в /crm/admin
 *   DEMO_NBT=off ...                                      не брать курс Нацбанка (по умолчанию берётся)
 *
 * Курс доллара на «сегодня» берётся с сайта Национального банка Таджикистана (nbt.tj, выгрузка XML) и становится
 * действующим курсом компании. Если сайт не ответил, остаётся последний курс из примера, скрипт об этом пишет.
 *
 * С DEMO_TENANT_ID данные пишутся в уже существующую компанию: её название, модули, лицензия, настройки, журнал
 * действий и сотрудники с доступом (вход тот же, что выдан в /crm/admin) остаются, демо-логины не создаются, пароль
 * не нужен. Заменяются только рабочие данные: объекты, квартиры, клиенты, договоры, касса, склад, стройка и т. д.
 * id данных получают суффикс компании, поэтому в одной базе могут жить несколько демо-компаний.
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import { TODAY, createSampleState, sellOf, type AppState, type Lead } from "@wedom/shared";
// The API owns password hashing; the script only needs the same `salt:hash` format.
import { hashPassword } from "../../../backend/src/common/password";

const DEMO_TENANT = "ten-demo";
const TENANT_ID = process.env.DEMO_TENANT_ID?.trim() || DEMO_TENANT;
/** A company created in the admin panel: only its working data is replaced, its people and settings stay. */
const OWN_COMPANY = TENANT_ID !== DEMO_TENANT;
const TENANT_NAME = "Samad Демо";
const EMAIL_DOMAIN = "samad.demo";
/** The example ЖК SAMAD (744 units at a negotiable price, no sales) is the real company's sample, not a showcase. */
const LEFT_OUT_PROJECTS = new Set(["prj-paradise"]);
/** The website sample names two of its complexes like placeholders; on a presentation they should sound real. */
const RENAMES: [string, string][] = [
  ["ЖК Образец", "ЖК Навбахор"],
  ["ЖК Пример", "ЖК Ситора"],
];
const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];

const prisma = new PrismaClient();
type Tx = Prisma.TransactionClient;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(T.*)?$/;
const ISO_MONTH = /^(\d{4})-(\d{2})$/;

function localToday(): string {
  const date = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function dayNumber(iso: string): number {
  return Math.round(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000);
}

function fromDayNumber(day: number): string {
  return new Date(day * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Moves every date of the sample by the same number of days, and every month period (payroll, housing) by the same
 * number of calendar months, so that the sample's «today» lands on the real one and the story stays consistent.
 */
function shiftDates<T>(value: T, days: number, months: number): T {
  if (typeof value === "string") {
    const date = ISO_DATE.exec(value);
    if (date) return `${fromDayNumber(dayNumber(value.slice(0, 10)) + days)}${date[4] ?? ""}` as T;
    const month = ISO_MONTH.exec(value);
    if (month) {
      const index = Number(month[1]) * 12 + Number(month[2]) - 1 + months;
      return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}` as T;
    }
    return relabel(value, months) as T;
  }
  if (Array.isArray(value)) return value.map((item) => shiftDates(item, days, months)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[key] = shiftDates(item, days, months);
    return out as T;
  }
  return value;
}

/** Real-sounding complex names, and «за октябрь» in a task follows the dates when they move to another month. */
function relabel(text: string, months: number): string {
  let out = text;
  for (const [from, to] of RENAMES) out = out.split(from).join(to);
  return out.replace(/за (январь|февраль|март|апрель|май|июнь|июль|август|сентябрь|октябрь|ноябрь|декабрь)/g, (_match, name: string) => {
    const index = (((MONTHS.indexOf(name) + months) % 12) + 12) % 12;
    return `за ${MONTHS[index]}`;
  });
}

const FIRST_NAMES = ["Фарход", "Фарангис", "Дилшод", "Манижа", "Парвиз", "Нилуфар", "Шахром", "Мехрона", "Бехруз", "Тахмина", "Сухроб", "Гулноз", "Абдулло", "Шабнам", "Рустам", "Зебо", "Фируз", "Мадина", "Комил", "Фарзона", "Даврон", "Нигина", "Исмоил", "Ситора"];
const LAST_NAMES = ["Назаров", "Шарипова", "Гафуров", "Курбонова", "Олимов", "Раджабова", "Хакимов", "Мирзоева", "Ахмедов", "Сафарова", "Каримов", "Зоирова", "Наимов", "Латипова", "Шодиев", "Бобоева", "Икромов", "Асадова", "Валиев", "Хасанова", "Турсунов", "Абдуллоева", "Пулатов", "Рахмонова"];

/**
 * The website sample has 12 leads; a sales funnel on a presentation needs more. These are spread over every stage,
 * source and manager, with follow-ups around today, so the funnel, reminders and the «today» list are full.
 */
function extraLeads(today: string): Lead[] {
  const day = dayNumber(today);
  const plan: { stage: Lead["stage"]; source: Lead["source"]; project: string; rooms: string; budget: number; follow: number | null; waiting: boolean; note: string }[] = [
    { stage: "new", source: "instagram", project: "prj-park", rooms: "1 ком.", budget: 45000, follow: 0, waiting: true, note: "Спросила в директе цену 1-комнатной и рассрочку." },
    { stage: "new", source: "site", project: "prj-sample", rooms: "2 ком.", budget: 68000, follow: 0, waiting: true, note: "Заявка с сайта: семья из четырёх, нужен этаж не выше пятого." },
    { stage: "new", source: "call", project: "prj-park", rooms: "3 ком.", budget: 98000, follow: 1, waiting: false, note: "Звонил по рекламе на радио, перезвонить после 18:00." },
    { stage: "new", source: "facebook", project: "prj-sample", rooms: "2 ком.", budget: 72000, follow: 1, waiting: true, note: "Просит видео с объекта и план этажа." },
    { stage: "new", source: "banner", project: "prj-park", rooms: "Коммерция", budget: 140000, follow: 2, waiting: false, note: "Ищет помещение под кафе на первом этаже." },
    { stage: "progress", source: "instagram", project: "prj-park", rooms: "2 ком.", budget: 74000, follow: -1, waiting: true, note: "Отправили расчёт рассрочки на 24 месяца, ждём ответ." },
    { stage: "progress", source: "call", project: "prj-sample", rooms: "1 ком.", budget: 50000, follow: 0, waiting: false, note: "Покупает для сдачи в аренду, сравнивает с соседним ЖК." },
    { stage: "progress", source: "site", project: "prj-park", rooms: "3 ком.", budget: 105000, follow: 2, waiting: true, note: "Живёт в России, всё решает по WhatsApp, нужен договор на родственника." },
    { stage: "progress", source: "facebook", project: "prj-sample", rooms: "2 ком.", budget: 69000, follow: 3, waiting: false, note: "Интересует первый взнос 30% и остаток на 18 месяцев." },
    { stage: "progress", source: "banner", project: "prj-park", rooms: "1 ком.", budget: 47000, follow: 5, waiting: false, note: "Студент с родителями, вернутся после сессии." },
    { stage: "showing", source: "instagram", project: "prj-park", rooms: "2 ком.", budget: 79000, follow: 0, waiting: false, note: "Показ сегодня в 15:00, блок А, этаж 6." },
    { stage: "showing", source: "call", project: "prj-sample", rooms: "3 ком.", budget: 112000, follow: 1, waiting: false, note: "Показ завтра, придут с супругой и отцом." },
    { stage: "showing", source: "site", project: "prj-park", rooms: "Пентхаус", budget: 175000, follow: 2, waiting: true, note: "Хочет пентхаус с террасой, показ в субботу." },
    { stage: "showing", source: "facebook", project: "prj-sample", rooms: "1 ком.", budget: 52000, follow: 4, waiting: false, note: "Смотрели макет в офисе, просит показ на объекте." },
    { stage: "reserve", source: "instagram", project: "prj-park", rooms: "2 ком.", budget: 81000, follow: 1, waiting: false, note: "Бронь на 3 дня, задаток 500 $ внесёт завтра." },
    { stage: "reserve", source: "call", project: "prj-sample", rooms: "3 ком.", budget: 99000, follow: 2, waiting: true, note: "Бронь, ждём перевод первого взноса из Москвы." },
    { stage: "reserve", source: "site", project: "prj-park", rooms: "1 ком.", budget: 49000, follow: 3, waiting: false, note: "Бронь до понедельника, согласовывает сумму с банком." },
    { stage: "contract", source: "banner", project: "prj-park", rooms: "2 ком.", budget: 77000, follow: 0, waiting: false, note: "Готовим договор, подписание сегодня в 17:00." },
    { stage: "contract", source: "instagram", project: "prj-sample", rooms: "2 ком.", budget: 70000, follow: 1, waiting: false, note: "Договор отправлен на проверку юристу клиента." },
    { stage: "contract", source: "facebook", project: "prj-park", rooms: "3 ком.", budget: 101000, follow: null, waiting: false, note: "Подписали, первый взнос 30 000 $ в кассу." },
    { stage: "lost", source: "call", project: "prj-park", rooms: "1 ком.", budget: 40000, follow: null, waiting: false, note: "Не подошёл бюджет, ищет до 40 000 $." },
    { stage: "lost", source: "site", project: "prj-sample", rooms: "2 ком.", budget: 65000, follow: null, waiting: false, note: "Выбрал готовое жильё, не хочет ждать сдачи." },
    { stage: "lost", source: "instagram", project: "prj-park", rooms: "Коммерция", budget: 90000, follow: null, waiting: false, note: "Нужна площадь больше 150 м²." },
    { stage: "new", source: "site", project: "prj-example", rooms: "2 ком.", budget: 0, follow: 2, waiting: false, note: "Спрашивает про вторичную продажу в сданном доме." },
  ];
  const managers = ["emp-m1", "emp-m2", "emp-m1", "emp-m2", "emp-rop"];
  return plan.map((item, index) => {
    const first = FIRST_NAMES[index % FIRST_NAMES.length];
    const last = LAST_NAMES[index % LAST_NAMES.length];
    const code = ["90", "91", "92", "93", "98", "88", "55"][index % 7];
    const digits = String(1_000_000 + ((index * 7_919 + 31_337) % 9_000_000)).slice(-7);
    return {
      id: `ld-x${index + 1}`,
      stage: item.stage,
      clientName: `${last} ${first}`,
      phone: `+992 ${code} ${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5, 7)}`,
      source: item.source,
      projectId: item.project,
      roomsLabel: item.rooms,
      budget: item.budget,
      budgetCurrency: "USD",
      managerId: managers[index % managers.length] ?? "emp-m1",
      nextFollowupAt: item.follow === null ? null : fromDayNumber(day + item.follow),
      waiting: item.waiting,
      notes: [{ at: `${fromDayNumber(day - 1 - (index % 6))}T${String(9 + (index % 8)).padStart(2, "0")}:${index % 2 ? "15" : "40"}:00`, author: "Менеджер", text: item.note }],
    };
  });
}

function buildState(today: string): AppState {
  const raw = createSampleState();
  const days = dayNumber(today) - dayNumber(TODAY);
  const months = (Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7))) - (Number(TODAY.slice(0, 4)) * 12 + Number(TODAY.slice(5, 7)));
  const state = shiftDates(raw, days, months);
  const keepProject = (projectId: string | null | undefined) => !projectId || !LEFT_OUT_PROJECTS.has(projectId);
  const units = state.units.filter((unit) => keepProject(unit.projectId));
  const unitIds = new Set(units.map((unit) => unit.id));
  return {
    ...state,
    leads: [...state.leads, ...extraLeads(today)],
    projects: state.projects.filter((project) => keepProject(project.id)),
    blocks: state.blocks.filter((block) => keepProject(block.projectId)),
    units,
    construction: state.construction.filter((task) => state.blocks.some((block) => block.id === task.blockId && keepProject(block.projectId))),
    housingCharges: state.housingCharges.filter((row) => unitIds.has(row.unitId)),
    housingRequests: state.housingRequests.filter((row) => unitIds.has(row.unitId)),
    users: state.users.map((user) => ({ ...user, email: user.email.replace(/@.*$/, `@${EMAIL_DOMAIN}`) })),
  };
}

/**
 * Gives every record id of the sample a company suffix (`prj-park` → `prj-park-9a1f67`) and rewrites every reference,
 * so the same sample can fill several companies of one database. A suffix keeps the id prefixes the code relies on
 * (`cash-…`, `cash-refund-…`) and the `cash-<payment id>` convention. References such as `payroll:<id>` follow too.
 */
function withIdSuffix(state: AppState, suffix: string): { state: AppState; ids: Set<string> } {
  const lists: { id: string }[][] = [
    state.projects, state.blocks, state.units, state.employees, state.users, state.clients, state.leads, state.contracts, state.scheduleItems,
    state.payments, state.accounts, state.categories, state.counterparties, state.cashTx, state.rates, state.stocks, state.invoices,
    state.requisitions, state.tasks, state.notifications, state.construction, state.assets, state.payroll, state.housingCharges,
    state.housingRequests, state.rules, state.smsTemplates, state.audit,
  ];
  const map = new Map<string, string>();
  for (const list of lists) for (const row of list) map.set(row.id, `${row.id}${suffix}`);
  const swap = (value: unknown): unknown => {
    if (typeof value === "string") {
      const direct = map.get(value);
      if (direct) return direct;
      const colon = value.indexOf(":");
      if (colon > 0 && map.has(value.slice(colon + 1))) return `${value.slice(0, colon + 1)}${map.get(value.slice(colon + 1))}`;
      return value;
    }
    if (Array.isArray(value)) return value.map(swap);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, swap(item)]));
    return value;
  };
  return { state: swap(state) as AppState, ids: new Set(map.values()) };
}

/**
 * The official USD rate of the National Bank of Tajikistan for the day, or the nearest earlier day it published one
 * (no rate is set on some holidays). Null when nbt.tj does not answer: the demo then keeps the sample's last rate.
 */
async function nbtUsdRate(today: string): Promise<{ date: string; value: number } | null> {
  for (let back = 0; back < 7; back += 1) {
    const date = fromDayNumber(dayNumber(today) - back);
    try {
      const response = await fetch(`https://nbt.tj/ru/kurs/export_xml.php?date=${date}&export=xmlout`, { signal: AbortSignal.timeout(15_000) });
      if (!response.ok) continue;
      const xml = await response.text();
      const usd = /<Valute[^>]*>(?:(?!<\/Valute>)[\s\S])*?<CharCode>USD<\/CharCode>(?:(?!<\/Valute>)[\s\S])*?<\/Valute>/.exec(xml)?.[0];
      const nominal = Number(/<Nominal>([\d.,]+)<\/Nominal>/.exec(usd ?? "")?.[1]?.replace(",", ".") ?? "");
      const value = Number(/<Value>([\d.,]+)<\/Value>/.exec(usd ?? "")?.[1]?.replace(",", ".") ?? "");
      if (nominal > 0 && value > 0) return { date, value: Math.round((value / nominal) * 10_000) / 10_000 };
    } catch {
      return null;
    }
  }
  return null;
}

/** Today's official rate becomes the company's rate in effect; the sample's history stays as it was. */
async function withNbtRate(state: AppState, today: string): Promise<AppState> {
  if (process.env.DEMO_NBT === "off") return state;
  const rate = await nbtUsdRate(today);
  if (!rate) {
    console.log("Курс НБТ получить не удалось (nbt.tj не ответил): действует последний курс примера.");
    return state;
  }
  console.log(`Курс НБТ на ${rate.date}: 1 USD = ${rate.value} TJS.`);
  const effectiveFrom = `${today}T08:00:00`;
  return {
    ...state,
    rates: [
      ...state.rates.filter((row) => row.effectiveFrom < effectiveFrom),
      { id: `fx-nbt-${rate.date}`, effectiveFrom, buyUsdToTjs: rate.value, sellTjsToUsd: sellOf(rate.value), createdBy: "Национальный банк (nbt.tj)" },
    ],
  };
}

async function writeChunks<T>(rows: T[], write: (chunk: T[]) => Promise<unknown>) {
  for (let offset = 0; offset < rows.length; offset += 200) {
    const chunk = rows.slice(offset, offset + 200);
    if (chunk.length > 0) await write(chunk);
  }
}

/**
 * Deletes the working data of the company, children before parents (the schema has no cascades). Keeps the tenant
 * row and its licence; for a company of its own also its modules, settings, audit trail and staff who can sign in.
 */
async function clearCompany(tx: Tx, sampleIds: Set<string>) {
  const tenantId = TENANT_ID;
  const keptEmployees = OWN_COMPANY
    ? (await tx.user.findMany({ where: { tenantId }, select: { employeeId: true } })).map((row) => row.employeeId)
    : [];
  const projectIds = (await tx.project.findMany({ where: { tenantId }, select: { id: true } })).map((row) => row.id);
  const unitIds = (await tx.unit.findMany({ where: { projectId: { in: projectIds } }, select: { id: true } })).map((row) => row.id);
  await tx.notificationRead.deleteMany({ where: { notification: { tenantId } } });
  if (!OWN_COMPANY) await tx.appRecord.deleteMany({ where: { tenantId, kind: { not: "licence" } } });
  await tx.leadNote.deleteMany({ where: { lead: { tenantId } } });
  await tx.paymentScheduleItem.deleteMany({ where: { contract: { tenantId } } });
  await tx.clientPayment.deleteMany({ where: { tenantId } });
  await tx.supplierInvoiceLine.deleteMany({ where: { invoice: { tenantId } } });
  await tx.requisitionLine.deleteMany({ where: { requisition: { tenantId } } });
  await tx.constructionTask.deleteMany({ where: { block: { projectId: { in: projectIds } } } });
  await tx.portalSession.deleteMany({ where: { client: { tenantId } } });
  await tx.housingCharge.deleteMany({ where: { unitId: { in: unitIds } } });
  await tx.housingRequest.deleteMany({ where: { unitId: { in: unitIds } } });
  await tx.unit.deleteMany({ where: { projectId: { in: projectIds } } });
  await tx.lead.deleteMany({ where: { tenantId } });
  await tx.contract.deleteMany({ where: { tenantId } });
  await tx.supplierInvoice.deleteMany({ where: { tenantId } });
  await tx.requisition.deleteMany({ where: { tenantId } });
  await tx.block.deleteMany({ where: { projectId: { in: projectIds } } });
  if (!OWN_COMPANY) await tx.user.deleteMany({ where: { tenantId } });
  await tx.employee.deleteMany({ where: { tenantId, id: { notIn: keptEmployees } } });
  await tx.project.deleteMany({ where: { tenantId } });
  await tx.client.deleteMany({ where: { tenantId } });
  await tx.cashTransaction.deleteMany({ where: { tenantId } });
  await tx.account.deleteMany({ where: { tenantId } });
  await tx.cashCategory.deleteMany({ where: { tenantId } });
  await tx.counterparty.deleteMany({ where: { tenantId } });
  await tx.exchangeRate.deleteMany({ where: { tenantId } });
  await tx.warehouseStock.deleteMany({ where: { tenantId } });
  await tx.workTask.deleteMany({ where: { tenantId } });
  await tx.notification.deleteMany({ where: { tenantId } });
  await tx.asset.deleteMany({ where: { tenantId } });
  await tx.payrollItem.deleteMany({ where: { tenantId } });
  await tx.alertRule.deleteMany({ where: { tenantId } });
  await tx.smsTemplate.deleteMany({ where: { tenantId } });
  // A company of its own keeps its audit trail: only the sample's own entries from an earlier run are replaced.
  await tx.auditLog.deleteMany({ where: OWN_COMPANY ? { tenantId, id: { in: [...sampleIds] } } : { tenantId } });
  if (!OWN_COMPANY) await tx.tenantModule.deleteMany({ where: { tenantId } });
}

async function writeCompany(tx: Tx, demo: AppState, passwordOf: (email: string) => string) {
  const tenantId = TENANT_ID;
  const t = demo.tenant;
  if (!OWN_COMPANY) {
    const tenant = { name: TENANT_NAME, inn: t.inn, city: t.city, baseCurrency: t.baseCurrency, secondaryCurrency: t.secondaryCurrency, tariffPerUnit: t.tariffPerUnit, minAnnualFee: t.minAnnualFee, status: "active" };
    await tx.tenant.upsert({ where: { id: tenantId }, update: tenant, create: { id: tenantId, ...tenant } });
    await tx.tenantModule.createMany({ data: Object.entries(demo.modules).map(([moduleKey, isEnabled]) => ({ tenantId, moduleKey, isEnabled })) });
  }

  await writeChunks(demo.employees, (rows) => tx.employee.createMany({
    data: rows.map((row) => ({ id: row.id, tenantId, fullName: row.fullName, position: row.position, department: row.department, phone: row.phone, salaryTjs: row.salaryTjs, salesPercent: row.salesPercent, status: row.status })),
  }));
  await writeChunks(OWN_COMPANY ? [] : demo.users, (rows) => tx.user.createMany({
    data: rows.map((row) => ({ id: row.id, tenantId, employeeId: row.employeeId, email: row.email, phone: row.phone, phoneKey: null, role: row.role, active: row.active, emailVerified: true, passwordHash: passwordOf(row.email) })),
  }));
  await tx.project.createMany({ data: demo.projects.map((row) => ({ id: row.id, tenantId, name: row.name, address: row.address, status: row.status })) });
  await tx.block.createMany({
    data: demo.blocks.map((row) => ({
      id: row.id, projectId: row.projectId, name: row.name, floors: row.floors, entrances: row.entrances, constructionStatus: row.constructionStatus,
      plannedCompletion: row.plannedCompletion, commissionedAt: row.commissionedAt, showProgressToBuyers: row.showProgressToBuyers, readinessPct: row.readinessPct,
      delayDays: row.delayDays, currentStage: row.currentStage, foremanId: row.foremanId, lastVerifiedAt: row.lastVerifiedAt, plannedBudgetTjs: row.plannedBudgetTjs, facadeImageUrl: row.facadeImageUrl,
    })),
  });
  await writeChunks(demo.units, (rows) => tx.unit.createMany({
    data: rows.map((row) => ({ id: row.id, blockId: row.blockId, projectId: row.projectId, entrance: row.entrance, floor: row.floor, unitNumber: row.unitNumber, category: row.category, rooms: row.rooms, areaSqm: row.areaSqm, pricePerSqm: row.pricePerSqm, currency: row.currency, status: row.status })),
  }));
  await writeChunks(demo.clients, (rows) => tx.client.createMany({
    data: rows.map((row) => ({ id: row.id, tenantId, fullName: row.fullName, phone: row.phone, birthDate: row.birthDate, passportSeries: row.passportSeries, passportIssuedBy: row.passportIssuedBy, passportIssuedAt: row.passportIssuedAt, inn: row.inn, address: row.address, note: row.note, portalActive: row.portalActive })),
  }));
  await writeChunks(demo.leads, (rows) => tx.lead.createMany({
    data: rows.map((row) => ({ id: row.id, tenantId, stage: row.stage, clientName: row.clientName, phone: row.phone, source: row.source, projectId: row.projectId, roomsLabel: row.roomsLabel, budget: row.budget, budgetCurrency: row.budgetCurrency, managerId: row.managerId, nextFollowupAt: row.nextFollowupAt, waiting: row.waiting })),
  }));
  await writeChunks(
    demo.leads.flatMap((lead) => lead.notes.map((note, index) => ({ id: `${lead.id}-note-${index + 1}`, leadId: lead.id, at: note.at, author: note.author, text: note.text }))),
    (data) => tx.leadNote.createMany({ data }),
  );
  await writeChunks(demo.contracts, (rows) => tx.contract.createMany({
    data: rows.map((row) => ({ id: row.id, tenantId, number: row.number, unitId: row.unitId, clientId: row.clientId, managerId: row.managerId, signedDate: row.signedDate, currency: row.currency, exchangeRate: row.exchangeRate, totalAmount: row.totalAmount, downPayment: row.downPayment, status: row.status })),
  }));
  await writeChunks(demo.scheduleItems, (rows) => tx.paymentScheduleItem.createMany({
    data: rows.map((row) => ({ id: row.id, contractId: row.contractId, installmentNumber: row.installmentNumber, dueDate: row.dueDate, plannedAmount: row.plannedAmount, paidAmount: row.paidAmount })),
  }));
  await writeChunks(demo.payments, (rows) => tx.clientPayment.createMany({
    data: rows.map((row) => ({
      id: row.id, tenantId, contractId: row.contractId, unitId: row.unitId, clientId: row.clientId, paidAt: row.paidAt, paymentType: row.paymentType, currency: row.currency, amount: row.amount,
      exchangeRate: row.exchangeRate, amountUsd: row.amountUsd, amountTjs: row.amountTjs, purpose: row.purpose, status: row.status, liquidationReason: row.liquidationReason, liquidatedBy: row.liquidatedBy, liquidatedAt: row.liquidatedAt,
    })),
  }));
  await tx.account.createMany({ data: demo.accounts.map((row) => ({ id: row.id, tenantId, name: row.name, type: row.type, currency: row.currency, balance: row.balance })) });
  await tx.cashCategory.createMany({ data: demo.categories.map((row) => ({ id: row.id, tenantId, kind: row.kind, name: row.name, parentId: row.parentId })) });
  await tx.counterparty.createMany({ data: demo.counterparties.map((row) => ({ id: row.id, tenantId, name: row.name, inn: row.inn, contact: row.contact, phone: row.phone, specialty: row.specialty })) });
  await writeChunks(demo.cashTx, (rows) => tx.cashTransaction.createMany({
    data: rows.map((row) => ({
      id: row.id, tenantId, number: row.number, txDate: row.txDate, type: row.type, accountId: row.accountId, counterAccountId: row.counterAccountId, projectId: row.projectId, categoryId: row.categoryId,
      contractId: row.contractId, counterpartyId: row.counterpartyId, currency: row.currency, amount: row.amount, exchangeRate: row.exchangeRate, amountUsd: row.amountUsd, amountTjs: row.amountTjs,
      balanceAfter: row.balanceAfter, purpose: row.purpose, status: row.status, liquidationReason: row.liquidationReason, liquidatedBy: row.liquidatedBy, paymentId: row.paymentId,
    })),
  }));
  await tx.exchangeRate.createMany({ data: demo.rates.map((row) => ({ id: row.id, tenantId, effectiveFrom: row.effectiveFrom, buyUsdToTjs: row.buyUsdToTjs, sellTjsToUsd: row.sellTjsToUsd, createdBy: row.createdBy })) });
  await tx.warehouseStock.createMany({ data: demo.stocks.map((row) => ({ id: row.id, tenantId, projectId: row.projectId, material: row.material, unit: row.unit, quantity: row.quantity, avgPriceUsd: row.avgPriceUsd, avgPriceTjs: row.avgPriceTjs })) });
  await tx.supplierInvoice.createMany({
    data: demo.invoices.map((row) => ({
      id: row.id, tenantId, number: row.number, date: row.date, projectId: row.projectId, supplierDoc: row.supplierDoc, counterpartyId: row.counterpartyId, settlement: row.settlement, currency: row.currency,
      amount: row.amount, exchangeRate: row.exchangeRate, amountUsd: row.amountUsd, amountTjs: row.amountTjs, note: row.note, status: row.status, liquidationReason: row.liquidationReason,
    })),
  });
  await tx.supplierInvoiceLine.createMany({
    data: demo.invoices.flatMap((invoice) => invoice.lines.map((line) => ({ invoiceId: invoice.id, material: line.material, unit: line.unit, quantity: line.quantity, price: line.price, currency: line.currency }))),
  });
  await tx.requisition.createMany({
    data: demo.requisitions.map((row) => ({ id: row.id, tenantId, number: row.number, date: row.date, type: row.type, fromProjectId: row.fromProjectId, toLabel: row.toLabel, amountUsd: row.amountUsd, amountTjs: row.amountTjs, createdBy: row.createdBy, issuedBy: row.issuedBy, status: row.status })),
  });
  await tx.requisitionLine.createMany({
    data: demo.requisitions.flatMap((requisition) => requisition.lines.map((line) => ({ requisitionId: requisition.id, material: line.material, unit: line.unit, quantity: line.quantity }))),
  });
  await tx.workTask.createMany({
    data: demo.tasks.map((row) => ({ id: row.id, tenantId, title: row.title, category: row.category, bucket: row.bucket, dueDate: row.dueDate, done: row.done, projectId: row.projectId, blockId: row.blockId, phone: row.phone, assigneeId: row.assigneeId, mine: row.mine })),
  });
  await tx.notification.createMany({
    data: demo.notifications.map((row) => ({ id: row.id, tenantId, at: row.at, author: row.author, title: row.title, body: row.body, href: row.href, critical: row.critical, rule: row.rule, read: row.read })),
  });
  await tx.constructionTask.createMany({
    data: demo.construction.map((row) => ({ id: row.id, blockId: row.blockId, stageName: row.stageName, plannedStart: row.plannedStart, plannedEnd: row.plannedEnd, progressPct: row.progressPct, delayDays: row.delayDays, responsibleId: row.responsibleId })),
  });
  await tx.asset.createMany({
    data: demo.assets.map((row) => ({ id: row.id, tenantId, name: row.name, inventoryNo: row.inventoryNo, molId: row.molId, location: row.location, projectId: row.projectId, bookValueTjs: row.bookValueTjs, depreciationTjs: row.depreciationTjs })),
  });
  await tx.payrollItem.createMany({
    data: demo.payroll.map((row) => ({ id: row.id, tenantId, employeeId: row.employeeId, period: row.period, baseSalary: row.baseSalary, bonus: row.bonus, advance: row.advance, deduction: row.deduction, paid: row.paid })),
  });
  await writeChunks(demo.housingCharges, (rows) => tx.housingCharge.createMany({
    data: rows.map((row) => ({ id: row.id, unitId: row.unitId, period: row.period, areaSqm: row.areaSqm, tariffPerSqm: row.tariffPerSqm, charged: row.charged, paid: row.paid })),
  }));
  await tx.housingRequest.createMany({ data: demo.housingRequests.map((row) => ({ id: row.id, unitId: row.unitId, at: row.at, author: row.author, phone: row.phone, text: row.text, status: row.status })) });
  await tx.alertRule.createMany({
    data: demo.rules.map((row) => ({ id: row.id, tenantId, eventType: row.eventType, thresholdUsd: row.thresholdUsd, notifyInApp: row.notifyInApp, notifyWhatsapp: row.notifyWhatsapp, notifyTelegram: row.notifyTelegram, active: row.active })),
  });
  await tx.smsTemplate.createMany({ data: demo.smsTemplates.map((row) => ({ id: row.id, tenantId, name: row.name, channel: row.channel, body: row.body })) });
  await tx.auditLog.createMany({ data: demo.audit.map((row) => ({ id: row.id, tenantId, at: row.at, actor: row.actor, action: row.action, entity: row.entity, entityId: row.entityId, reason: row.reason })) });
  await tx.portalSession.createMany({ data: demo.portalSessions.map((row) => ({ clientId: row.clientId, lastSeen: row.lastSeen, devices: row.devices })) });
}

async function main() {
  const today = process.env.DEMO_TODAY?.trim() || localToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error(`DEMO_TODAY должен быть датой ГГГГ-ММ-ДД, а не «${today}»`);
  const password = process.env.DEMO_PASSWORD ?? "";
  if (password && password.length < 10) throw new Error("DEMO_PASSWORD короче 10 символов: для компании, которую показывают людям, нужен пароль понадёжнее");

  let demo = await withNbtRate(buildState(today), today);
  let sampleIds = new Set<string>();
  if (OWN_COMPANY) {
    const company = await prisma.tenant.findUnique({ where: { id: TENANT_ID }, select: { name: true, status: true } });
    if (!company) throw new Error(`Компании ${TENANT_ID} нет в этой базе: сначала создайте её в /crm/admin`);
    ({ state: demo, ids: sampleIds } = withIdSuffix(demo, `-${TENANT_ID.replace(/^ten-/, "").replace(/[^a-z0-9]/gi, "").slice(0, 6)}`));
    await prisma.$transaction(async (tx) => {
      await clearCompany(tx, sampleIds);
      await writeCompany(tx, demo, () => "");
    }, { maxWait: 20_000, timeout: 300_000 });
    const people = await prisma.user.findMany({ where: { tenantId: TENANT_ID }, select: { email: true, phone: true, role: true } });
    report(demo, today, company.name);
    console.log(`Вход — прежний: ${people.map((user) => `${user.email || user.phone} (${user.role})`).join(", ")}`);
    if (company.status !== "active") console.log(`Внимание: компания в статусе «${company.status}», вход в неё закрыт.`);
    return;
  }
  const existing = new Map(
    (await prisma.user.findMany({ where: { tenantId: TENANT_ID }, select: { email: true, passwordHash: true } })).map((row) => [row.email, row.passwordHash]),
  );
  // Another company must not own one of the demo e-mails: the unique index would fail half-way and say nothing useful.
  const foreign = await prisma.user.findMany({ where: { email: { in: demo.users.map((user) => user.email) }, tenantId: { not: TENANT_ID } }, select: { email: true } });
  if (foreign.length > 0) throw new Error(`Почты уже заняты другой компанией: ${foreign.map((row) => row.email).join(", ")}`);
  const fresh = password ? hashPassword(password) : null;
  const passwordOf = (email: string): string => {
    const hash = fresh ?? existing.get(email);
    if (!hash) throw new Error(`У ${email} ещё нет пароля: запустите с DEMO_PASSWORD=...`);
    return hash;
  };
  demo.users.forEach((user) => passwordOf(user.email));

  await prisma.$transaction(async (tx) => {
    await clearCompany(tx, sampleIds);
    await writeCompany(tx, demo, passwordOf);
  }, { maxWait: 20_000, timeout: 300_000 });

  report(demo, today, TENANT_NAME);
  console.log(`Вход: ${demo.users.map((user) => `${user.email} (${user.role})`).join(", ")}`);
  console.log(password ? "Пароль: тот, что в DEMO_PASSWORD." : "Пароли прежние.");
}

function report(demo: AppState, today: string, name: string) {
  const sold = demo.units.filter((unit) => unit.status === "sold" || unit.status === "installment").length;
  console.log(`«${name}» (${TENANT_ID}) заполнена на ${today}.`);
  console.log(
    `объекты ${demo.projects.length}, блоки ${demo.blocks.length}, помещения ${demo.units.length} (продано и в рассрочке ${sold}), клиенты ${demo.clients.length}, ` +
      `лиды ${demo.leads.length}, договоры ${demo.contracts.length}, платежи ${demo.payments.length}, ордера ${demo.cashTx.length}, ` +
      `накладные ${demo.invoices.length}, заявки ${demo.requisitions.length}, задачи ${demo.tasks.length}, этапы стройки ${demo.construction.length}`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
