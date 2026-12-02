import { Injectable } from "@nestjs/common";
import { formatDate, formatMoney, formatQty, payrollNet, periodLabel } from "@wedom/shared";
import { Prisma, prisma } from "@wedom/db";
import { may } from "../common/permissions";
import { toPlain } from "../common/plain";
import { tenantUnitIds } from "../common/tenant-scope";
import { visibleTo } from "../notifications/notifications.service";
import type { AuthUser } from "../auth/auth-user";

const PER_GROUP = 6;
/** One row more than a group shows: its presence is how the palette learns that the section holds more. */
const FETCH = PER_GROUP + 1;
const MIN_TERM = 2;
const MAX_TERM = 64;

export interface SearchItem {
  id: string;
  /** The text the screen shows; also the term the table filter is seeded with, unless `filter` says otherwise. */
  title: string;
  subtitle: string;
  /**
   * What the target screen should filter by. An empty string means «do not filter»: a ЖК or a блок is not a
   * row inside some list but the board the palette has to open, and seeding the unit search with its name
   * would leave the screen empty.
   */
  filter?: string;
  /**
   * Row id for screens that can open a record as a card (a client, a contract). The palette puts it into the
   * link, so one Enter lands on the card instead of on a filtered list the person then clicks through.
   */
  openId?: string;
  /** Sections that show one object at a time need to be moved there first; the palette adds it to the link. */
  scope?: { projectId: string; blockId?: string };
}

export interface SearchGroup {
  /** Module key of the section this group jumps to; its `view` right decides whether the group appears at all. */
  module: string;
  label: string;
  items: SearchItem[];
  /** Six rows is what the palette shows; this says the section really holds more of them. */
  truncated: boolean;
}

/**
 * What the request may look at. A group answers for its own module, but names of people live in `clients`,
 * so a group that quotes them has to ask: otherwise the palette would tell a cashier that «Азизов» exists,
 * and the jump would land on a screen that cannot show the row — the payment journal builds those names from
 * the clients domain, which that role never receives.
 */
export interface GroupContext {
  tenantId: string;
  canSeeClients: boolean;
  /** Who is asking: notifications are addressed to an audience, so their group needs the person, not the tenant. */
  viewer: AuthUser;
}

interface GroupSpec {
  module: string;
  label: string;
  find: (ctx: GroupContext, term: string) => Promise<SearchItem[]>;
}

/**
 * This cluster folds only ASCII: `lower('Азизов')` answers 'Азизов', and `ILIKE`/`~*` miss Cyrillic, so
 * `mode: "insensitive"` alone silently loses every name typed in another case. The term is folded in
 * JavaScript, where Unicode folding works, into the spellings people actually type and all forms are matched.
 * `%` and `_` are LIKE masks, not data: a person typing «50%» means those exact characters, not «anything
 * after 50», so they are escaped — Postgres uses the backslash as the default LIKE escape character, and the
 * term always arrives as a parameter.
 */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`);
const like = (value: string) => ({ contains: escapeLike(value), mode: "insensitive" as const });
const upperFirst = (word: string) => (word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : word);

export function termForms(term: string): string[] {
  // Names are written with a capital after every separator, not only after a space: «Сомон-Парк», «Навруз-10».
  const titleSegments = term.replace(/(^|[\s-])(\S)/g, (_, separator: string, letter: string) => separator + letter.toUpperCase());
  const forms = [term, upperFirst(term), term.toUpperCase(), term.split(/\s+/).filter(Boolean).map(upperFirst).join(" "), titleSegments];
  return [...new Set(forms.filter((form) => form !== ""))];
}

function matchAny<W>(fields: readonly (keyof W)[], term: string): W[] {
  return fields.flatMap((field) => termForms(term).map((form) => ({ [field]: like(form) }) as unknown as W));
}

const digits = (value: string | null | undefined) => (value ?? "").replace(/\D/g, "");

/** A term that is nothing but a number. «Иванов 90 101» mixes a name with a fragment and stays exact. */
function phoneRun(term: string): string {
  const clean = term.trim();
  if (!/^[\d+][\d\s()+\-.]*$/.test(clean)) return "";
  const run = digits(clean);
  return run.length >= 5 ? run : "";
}

/**
 * `contains` compares characters, so «901013152» never finds the same number saved as «+992 90 101 31 52»:
 * separators typed from a call log, a passport form or Excel differ from the ones saved years ago. A mask
 * between the digits keeps their order and ignores any separators, which is deliberately too wide — so every
 * candidate row is checked again on its own digits in JavaScript, where nothing but the real number passes.
 */
const phoneMask = (run: string) => run.split("").join("%");
const PHONE_WINDOW = 40;

function appendPhoneHits<T extends { id: string; phone: string | null }>(exact: T[], candidates: T[], run: string, cap: number): T[] {
  const out = exact.slice(0, cap);
  const seen = new Set(out.map((row) => row.id));
  for (const row of candidates) {
    if (out.length >= cap) break;
    if (seen.has(row.id) || !digits(row.phone).includes(run)) continue;
    seen.add(row.id);
    out.push(row);
  }
  return out;
}

/** Exact hits lead; the scan for the same digits only runs while the group still has free slots. */
async function withPhoneHits<T extends { id: string; phone: string | null }>(
  run: string,
  exact: () => Promise<T[]>,
  loose: () => Promise<T[]>,
  cap = FETCH,
): Promise<T[]> {
  const rows = await exact();
  if (!run || rows.length >= cap) return rows;
  return appendPhoneHits(rows, await loose(), run, cap);
}

const byPhone = (run: string) => ({ contains: phoneMask(run) });

/**
 * Periods are stored as «2026-10» and said as «октябрь». A row of a schedule or of a payroll sheet is worth
 * finding by either, but only when the term says nothing else: otherwise «Марина» would search March.
 */
const MONTH_WORDS: Record<string, number> = {
  янв: 1, январь: 1, января: 1, январе: 1,
  фев: 2, февраль: 2, февраля: 2, феврале: 2,
  мар: 3, март: 3, марта: 3, марте: 3,
  апр: 4, апрель: 4, апреля: 4, апреле: 4,
  май: 5, мая: 5,
  июн: 6, июнь: 6, июня: 6, июне: 6,
  июл: 7, июль: 7, июля: 7, июле: 7,
  авг: 8, август: 8, августа: 8, августе: 8,
  сен: 9, сентябрь: 9, сентября: 9, сентябре: 9,
  окт: 10, октябрь: 10, октября: 10, октябре: 10,
  ноя: 11, ноябрь: 11, ноября: 11, ноябре: 11,
  дек: 12, декабрь: 12, декабря: 12, декабре: 12,
};

/** «2026-10», «октябрь 2026», «окт», «2026» → a fragment `contains` can compare with a stored period; anything else → null. */
function periodFragment(term: string): string | null {
  const clean = term.trim().toLocaleLowerCase("ru");
  if (!clean) return null;
  const iso = clean.match(/^(20\d{2})[-./](\d{1,2})$/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}`;
  let year = "";
  let month = 0;
  for (const token of clean.split(/[^0-9a-zа-яё]+/).filter(Boolean)) {
    if (/^20\d{2}$/.test(token)) year = token;
    else if (MONTH_WORDS[token]) month = MONTH_WORDS[token];
    else return null;
  }
  if (!year && !month) return null;
  if (!month) return year;
  const digits = String(month).padStart(2, "0");
  return year ? `${year}-${digits}` : `-${digits}`;
}

const space = (...parts: Array<string | null | undefined>) => parts.filter((part) => part && part !== "").join(" · ");

/** Russian plural forms for the small counters in the palette. */
function plural(count: number, one: string, few: string, many: string): string {
  const lastTwo = count % 100;
  const lastOne = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return many;
  if (lastOne === 1) return one;
  if (lastOne >= 2 && lastOne <= 4) return few;
  return many;
}

/**
 * Payments are rolled up per client: the screen filter is a person, a flat or a purpose, and a list of twelve
 * identical surnames would be useless. A role that may not read clients gets neither names nor counts by
 * person — it sees the purpose instead, which its journal really can filter by.
 */
async function findPayments(ctx: GroupContext, term: string): Promise<SearchItem[]> {
  const run = phoneRun(term);
  const people = ctx.canSeeClients
    ? await withPhoneHits(
        run,
        () =>
          prisma.client.findMany({
            where: { tenantId: ctx.tenantId, OR: matchAny<Prisma.ClientWhereInput>(["fullName", "phone"], term) },
            select: { id: true, fullName: true, phone: true },
            take: FETCH * 3,
          }),
        () =>
          prisma.client.findMany({
            where: { tenantId: ctx.tenantId, phone: byPhone(run) },
            select: { id: true, fullName: true, phone: true },
            orderBy: { fullName: "asc" },
            take: PHONE_WINDOW,
          }),
        FETCH * 3,
      )
    : [];
  const rows = await prisma.clientPayment.findMany({
    where: {
      tenantId: ctx.tenantId,
      OR: [
        ...(people.length ? [{ clientId: { in: people.map((person) => person.id) } }] : []),
        ...matchAny<Prisma.ClientPaymentWhereInput>(["purpose"], term),
      ],
    },
    orderBy: { paidAt: "desc" },
    take: 40,
  });
  if (!rows.length) return [];

  if (!ctx.canSeeClients) {
    const lastByPurpose = new Map<string, string>();
    for (const row of rows) if (!lastByPurpose.has(row.purpose)) lastByPurpose.set(row.purpose, row.paidAt);
    return [...lastByPurpose.entries()].slice(0, FETCH).map(([purpose, paidAt]) => ({
      id: `purpose:${purpose}`,
      title: purpose,
      subtitle: `от ${formatDate(paidAt)}`,
    }));
  }

  const unknown = [...new Set(rows.map((row) => row.clientId))].filter((id) => !people.some((person) => person.id === id));
  const extra = unknown.length
    ? await prisma.client.findMany({ where: { id: { in: unknown }, tenantId: ctx.tenantId }, select: { id: true, fullName: true } })
    : [];
  const names = new Map([...people, ...extra].map((person) => [person.id, person.fullName]));

  const byClient = new Map<string, { count: number; last: string }>();
  for (const row of rows) {
    const current = byClient.get(row.clientId);
    // Rows come newest first, so the first one seen is the latest payment of that client.
    byClient.set(row.clientId, { count: (current?.count ?? 0) + 1, last: current?.last ?? row.paidAt });
  }

  return [...byClient.entries()].slice(0, FETCH).map(([clientId, info]) => ({
    id: clientId,
    title: names.get(clientId) ?? "Платёж",
    subtitle: space(`${info.count} ${plural(info.count, "платёж", "платежа", "платежей")}`, `последний ${formatDate(info.last)}`),
  }));
}

/** Cash orders are found by number or purpose; each register screen lists its own order type. */
async function findCashOrder(ctx: GroupContext, term: string, type: string): Promise<SearchItem[]> {
  const rows = await prisma.cashTransaction.findMany({
    where: { tenantId: ctx.tenantId, type, OR: matchAny<Prisma.CashTransactionWhereInput>(["number", "purpose"], term) },
    orderBy: { txDate: "desc" },
    take: FETCH,
  });
  return rows.map((row) => ({
    id: row.id,
    title: row.number,
    // Отменённый ордер на экране живёт на вкладке «Ликвидированные», и без этой пометки человек открывал бы
    // пустой журнал: термин-то найден.
    subtitle: space(row.purpose, `${row.amount} ${row.currency}`, row.status === "liquidated" ? "ликвидирован" : null),
  }));
}

const UNIT_SHAPE = { block: { select: { id: true, name: true, projectId: true, project: { select: { name: true } } } } } as const;

/**
 * A flat is found by its number, and by its owner only for a role that may read clients. Units carry no
 * tenantId, so both lookups go through the tenant's blocks; the owner route starts from the contract,
 * because Unit has no relation to Contract.
 */
async function findUnits(ctx: GroupContext, term: string): Promise<SearchItem[]> {
  const scoped = { block: { project: { tenantId: ctx.tenantId } } };
  const byNumber = await prisma.unit.findMany({
    where: { ...scoped, OR: matchAny<Prisma.UnitWhereInput>(["unitNumber"], term) },
    include: UNIT_SHAPE,
    orderBy: { unitNumber: "asc" },
    take: FETCH,
  });
  const ownerRows = ctx.canSeeClients
    ? await prisma.contract.findMany({
        where: { tenantId: ctx.tenantId, client: { OR: matchAny<Prisma.ClientWhereInput>(["fullName"], term) } },
        select: { unitId: true, client: { select: { fullName: true } } },
        take: FETCH * 2,
      })
    : [];
  const ownerByUnit = new Map(ownerRows.map((row) => [row.unitId, row.client.fullName]));
  const missing = [...ownerByUnit.keys()].filter((id) => !byNumber.some((unit) => unit.id === id)).slice(0, FETCH);
  const byOwner = missing.length
    ? await prisma.unit.findMany({ where: { ...scoped, id: { in: missing } }, include: UNIT_SHAPE, orderBy: { unitNumber: "asc" } })
    : [];

  const seen = new Set<string>();
  const items: SearchItem[] = [];
  for (const unit of [...byNumber, ...byOwner]) {
    if (seen.has(unit.id) || items.length >= FETCH) continue;
    seen.add(unit.id);
    items.push({
      id: unit.id,
      title: unit.unitNumber,
      subtitle: space(`${unit.block.project.name} · ${unit.block.name}`, `${unit.floor} эт.`, ownerByUnit.get(unit.id)),
      scope: { projectId: unit.block.projectId, blockId: unit.block.id },
    });
  }
  return items;
}

/**
 * One word against one field, in every spelling the person might have typed. The `OR` of those spellings sits
 * on the where, not on the field: a Prisma string filter has no `OR`, and asking for one fails the query.
 */
const wordIn = (field: string, word: string): Prisma.ProjectWhereInput => ({
  OR: termForms(word).map((form) => ({ [field]: like(form) }) as Prisma.ProjectWhereInput),
});
/** All of the words have to be somewhere in the field: «Навруз 10» is really the card's «Навруз-10». */
const wordsIn = (field: string, words: string[]) => ({ AND: words.map((word) => wordIn(field, word)) });
const PLACE_FILLER = /^(жк|квартал|блок|корпус|подъезд)$/i;

/**
 * A complex is found by name or address, a блок by the phrase people actually say: «Навруз А»,
 * «Сомон-Парк блок Б». Such a hit opens the board instead of filtering a list, so it carries an empty filter —
 * seeding the unit search with a ЖК name would land the user on «нет квартир» instead of on the ЖК itself.
 */
async function findPlaces(ctx: GroupContext, term: string): Promise<SearchItem[]> {
  const words = term.trim().split(/\s+/).filter(Boolean);
  const meaningful = words.filter((word) => !PLACE_FILLER.test(word));

  // «ЖК Образец» is how a person says it and how the card is written, so the filler word must not be part of
  // the compared text; «Навруз 10» is written «Навруз-10», so each word is also matched on its own.
  const joined = meaningful.join(" ");
  const or: Prisma.ProjectWhereInput[] = matchAny<Prisma.ProjectWhereInput>(["name", "address"], term);
  if (joined && joined !== term.trim()) or.push(...matchAny<Prisma.ProjectWhereInput>(["name", "address"], joined));
  if (meaningful.length > 1) or.push(wordsIn("name", meaningful));
  const projects = await prisma.project.findMany({
    where: { tenantId: ctx.tenantId, OR: or },
    select: { id: true, name: true, address: true, _count: { select: { blocks: true } } },
    orderBy: { name: "asc" },
    take: FETCH,
  });

  const tail = words.length > 1 ? words[words.length - 1] : "";
  const head = words.slice(0, -1).filter((word) => !PLACE_FILLER.test(word));
  const blocks = tail.length <= 3 && head.length
    ? await prisma.block.findMany({
        where: {
          OR: termForms(tail).map((form) => ({ name: like(form) })),
          project: { tenantId: ctx.tenantId, AND: head.map((word) => wordIn("name", word)) },
        },
        select: { id: true, name: true, floors: true, project: { select: { id: true, name: true } } },
        orderBy: { name: "asc" },
        take: FETCH,
      })
    : [];

  const items: SearchItem[] = projects.map((project) => ({
    id: `place:${project.id}`,
    title: project.name,
    subtitle: space(`${project._count.blocks} ${plural(project._count.blocks, "блок", "блока", "блоков")}`, project.address),
    filter: "",
    scope: { projectId: project.id },
  }));
  for (const block of blocks) {
    if (items.length >= FETCH) break;
    items.push({
      id: `place:${block.project.id}:${block.id}`,
      title: `${block.project.name} · ${block.name}`,
      subtitle: `${block.floors} ${plural(block.floors, "этаж", "этажа", "этажей")}`,
      filter: "",
      scope: { projectId: block.project.id, blockId: block.id },
    });
  }
  return items;
}

/**
 * A resident request is what the managing company lives on: «протечка стояка, 15/4». The row carries no
 * tenantId of its own, so it is scoped through the tenant's units exactly like the housing screen does. The
 * filter text is the author, because the requests table shows an author column — the found phrase itself is
 * often a sentence, and a sentence in a filter box hides everything.
 */
async function findHousingRequests(ctx: GroupContext, term: string): Promise<SearchItem[]> {
  const unitIds = await tenantUnitIds(prisma, ctx.tenantId);
  if (!unitIds.length) return [];
  const rows = await prisma.housingRequest.findMany({
    where: { unitId: { in: unitIds }, OR: matchAny<Prisma.HousingRequestWhereInput>(["author", "phone", "text"], term) },
    orderBy: [{ at: "desc" }, { id: "desc" }],
    take: FETCH,
  });
  if (!rows.length) return [];
  const units = await prisma.unit.findMany({
    where: { id: { in: [...new Set(rows.map((row) => row.unitId))] } },
    select: { id: true, unitNumber: true },
  });
  const numberById = new Map(units.map((unit) => [unit.id, unit.unitNumber]));
  return rows.map((row) => ({
    id: row.id,
    openId: row.id,
    title: row.text.length > 64 ? `${row.text.slice(0, 63)}…` : row.text,
    subtitle: space(numberById.get(row.unitId), row.author, row.phone, row.at.slice(0, 10)),
    filter: row.author,
  }));
}

/**
 * Уведомления ищутся в пределах видимого именно этому человеку: список отобран по адресату (`all`, `role:…`,
 * `user:…`) и по скрытым им строкам, поэтому группа пользуется тем же helper, что и раздел, — иначе палитра
 * начала бы показывать чужие уведомления.
 */
async function findNotifications(ctx: GroupContext, term: string): Promise<SearchItem[]> {
  const rows = await prisma.notification.findMany({
    where: { ...visibleTo(ctx.viewer), OR: matchAny<Prisma.NotificationWhereInput>(["title", "body", "author"], term) },
    orderBy: [{ at: "desc" }, { id: "desc" }],
    take: FETCH,
  });
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    subtitle: space(row.author, row.at.slice(0, 10), row.critical ? "критично" : null),
    filter: row.title,
  }));
}

/** A contract row quotes its buyer's name, which belongs to the clients module: ask before printing it. */
async function findContracts(ctx: GroupContext, term: string): Promise<SearchItem[]> {
  const numberMatches = matchAny<Prisma.ContractWhereInput>(["number"], term);
  const rows = await prisma.contract.findMany({
    where: {
      tenantId: ctx.tenantId,
      OR: ctx.canSeeClients ? [...numberMatches, { client: { OR: matchAny<Prisma.ClientWhereInput>(["fullName"], term) } }] : numberMatches,
    },
    orderBy: { signedDate: "desc" },
    take: FETCH,
    include: { client: { select: { fullName: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    openId: row.id,
    title: row.number,
    subtitle: ctx.canSeeClients ? row.client.fullName : `от ${formatDate(row.signedDate)}`,
  }));
}

// Prisma отдаёт суммы ведомости Decimal-ом, а деньги в палитре печатаются числами.
const payrollNetOf = (row: { baseSalary: unknown; bonus: unknown; advance: unknown; deduction: unknown }) =>
  payrollNet({ baseSalary: Number(row.baseSalary), bonus: Number(row.bonus), advance: Number(row.advance), deduction: Number(row.deduction) });

/**
 * Строка ведомости — это человек и период. Термин перехода — фамилия: колонка «Сотрудник» показывает её целиком,
 * поэтому найденная строка остаётся на экране, а не исчезает под фильтром, которого таблица не знает.
 */
async function findPayroll(ctx: GroupContext, term: string): Promise<SearchItem[]> {
  const fragment = periodFragment(term);
  const people = await prisma.employee.findMany({
    where: { tenantId: ctx.tenantId, OR: matchAny<Prisma.EmployeeWhereInput>(["fullName", "position"], term) },
    select: { id: true, fullName: true },
  });
  const or: Prisma.PayrollItemWhereInput[] = [];
  if (people.length) or.push({ employeeId: { in: people.map((person) => person.id) } });
  if (fragment) or.push({ period: { contains: fragment } });
  if (!or.length) return [];
  const rows = await prisma.payrollItem.findMany({
    where: { tenantId: ctx.tenantId, OR: or },
    orderBy: [{ period: "desc" }, { employeeId: "asc" }],
    take: FETCH,
  });
  if (!rows.length) return [];
  const names = new Map(people.map((person) => [person.id, person.fullName]));
  const unknown = rows.map((row) => row.employeeId).filter((id) => !names.has(id));
  if (unknown.length) {
    const extra = await prisma.employee.findMany({ where: { tenantId: ctx.tenantId, id: { in: unknown } }, select: { id: true, fullName: true } });
    for (const person of extra) names.set(person.id, person.fullName);
  }
  return rows.map((row) => ({
    id: row.id,
    title: names.get(row.employeeId) || "—",
    subtitle: space(periodLabel(row.period), `к выплате ${formatMoney(payrollNetOf(row), "TJS")}`, row.paid ? "выплачена" : "не выплачена"),
  }));
}

/**
 * Этап стройки называют вслух — «каркас», «инженерные сети». Он живёт в одном блоке, а экран показывает один
 * блок за раз, поэтому находка несёт ещё ЖК и блок: без них список открылся бы на первом попавшемся блоке,
 * где такой работы нет.
 */
async function findSchedule(ctx: GroupContext, term: string): Promise<SearchItem[]> {
  const rows = await prisma.constructionTask.findMany({
    where: { block: { project: { tenantId: ctx.tenantId } }, OR: matchAny<Prisma.ConstructionTaskWhereInput>(["stageName", "note"], term) },
    orderBy: [{ blockId: "asc" }, { plannedStart: "asc" }],
    take: FETCH,
    include: { block: { select: { id: true, name: true, projectId: true, project: { select: { name: true } } } } },
  });
  return rows.map((row) => ({
    id: row.id,
    title: row.stageName,
    subtitle: space(`${row.block.project.name} · ${row.block.name}`, `${formatDate(row.plannedStart)} – ${formatDate(row.plannedEnd)}`, `готово ${formatQty(Number(row.progressPct))} %`),
    scope: { projectId: row.block.projectId, blockId: row.block.id },
  }));
}

const GROUPS: GroupSpec[] = [
  {
    module: "today",
    label: "Дела",
    find: async (ctx, term) => {
      const run = phoneRun(term);
      const rows = await withPhoneHits(
        run,
        () =>
          prisma.workTask.findMany({
            where: { tenantId: ctx.tenantId, OR: matchAny<Prisma.WorkTaskWhereInput>(["title", "phone"], term) },
            orderBy: { dueDate: "asc" },
            take: FETCH,
          }),
        () => prisma.workTask.findMany({ where: { tenantId: ctx.tenantId, phone: byPhone(run) }, orderBy: { dueDate: "asc" }, take: PHONE_WINDOW }),
      );
      return rows.map((row) => ({
        id: row.id,
        title: row.title,
        subtitle: space(`срок ${formatDate(row.dueDate)}`, row.phone, row.done ? "выполнена" : null),
      }));
    },
  },
  {
    // Уведомления — раздел общий, ищутся только в том, что адресовано этому человеку.
    module: "notifications",
    label: "Уведомления",
    find: findNotifications,
  },
  {
    module: "clients",
    label: "Клиенты",
    find: async (ctx, term) => {
      const run = phoneRun(term);
      const rows = await withPhoneHits(
        run,
        () =>
          prisma.client.findMany({
            where: { tenantId: ctx.tenantId, OR: matchAny<Prisma.ClientWhereInput>(["fullName", "phone", "inn", "passportSeries"], term) },
            orderBy: { fullName: "asc" },
            take: FETCH,
          }),
        () => prisma.client.findMany({ where: { tenantId: ctx.tenantId, phone: byPhone(run) }, orderBy: { fullName: "asc" }, take: PHONE_WINDOW }),
      );
      return rows.map((row) => ({ id: row.id, openId: row.id, title: row.fullName, subtitle: space(row.phone, row.inn && `ІНН ${row.inn}`) }));
    },
  },
  {
    module: "contracts",
    label: "Договоры",
    find: findContracts,
  },
  {
    module: "chess",
    label: "Помещения",
    find: findUnits,
  },
  {
    // Same section, another question: «where is it» instead of «which flat». A complex has no row of its own
    // in the units list, so this group is the only way to reach it from the palette.
    module: "chess",
    label: "ЖК и блоки",
    find: findPlaces,
  },
  {
    // Заявки жильцов — раздел управляющей компании: их ищут по тексту обращения и по телефону.
    module: "housing",
    label: "Заявки жильцов",
    find: findHousingRequests,
  },
  {
    module: "income",
    label: "Платежи клиентов",
    find: findPayments,
  },
  {
    module: "leads",
    label: "Лиды",
    find: async (ctx, term) => {
      const run = phoneRun(term);
      const rows = await withPhoneHits(
        run,
        () =>
          prisma.lead.findMany({
            where: { tenantId: ctx.tenantId, OR: matchAny<Prisma.LeadWhereInput>(["clientName", "phone", "source"], term) },
            orderBy: { id: "desc" },
            take: FETCH,
          }),
        () => prisma.lead.findMany({ where: { tenantId: ctx.tenantId, phone: byPhone(run) }, orderBy: { id: "desc" }, take: PHONE_WINDOW }),
      );
      return rows.map((row) => ({ id: row.id, title: row.clientName, subtitle: space(row.stage, row.phone) }));
    },
  },
  {
    module: "employees",
    label: "Сотрудники",
    find: async (ctx, term) => {
      const run = phoneRun(term);
      const rows = await withPhoneHits(
        run,
        () =>
          prisma.employee.findMany({
            where: { tenantId: ctx.tenantId, OR: matchAny<Prisma.EmployeeWhereInput>(["fullName", "position", "phone"], term) },
            orderBy: { fullName: "asc" },
            take: FETCH,
          }),
        () => prisma.employee.findMany({ where: { tenantId: ctx.tenantId, phone: byPhone(run) }, orderBy: { fullName: "asc" }, take: PHONE_WINDOW }),
      );
      return rows.map((row) => ({ id: row.id, title: row.fullName, subtitle: space(row.position, row.phone) }));
    },
  },
  {
    module: "counterparties",
    label: "Контрагенты",
    find: async (ctx, term) => {
      const rows = await prisma.counterparty.findMany({
        where: { tenantId: ctx.tenantId, OR: matchAny<Prisma.CounterpartyWhereInput>(["name", "inn", "specialty"], term) },
        orderBy: { name: "asc" },
        take: FETCH,
      });
      return rows.map((row) => ({ id: row.id, title: row.name, subtitle: space(row.specialty, row.inn) }));
    },
  },
  {
    module: "requisitions",
    label: "Заявки на склад",
    find: async (ctx, term) => {
      const rows = await prisma.requisition.findMany({
        where: { tenantId: ctx.tenantId, OR: matchAny<Prisma.RequisitionWhereInput>(["number", "toLabel", "createdBy"], term) },
        orderBy: { date: "desc" },
        take: FETCH,
      });
      return rows.map((row) => ({ id: row.id, title: row.number, subtitle: space(row.toLabel, row.createdBy) }));
    },
  },
  {
    module: "invoices",
    label: "Накладные",
    find: async (ctx, term) => {
      const rows = await prisma.supplierInvoice.findMany({
        where: { tenantId: ctx.tenantId, OR: matchAny<Prisma.SupplierInvoiceWhereInput>(["number", "supplierDoc", "note"], term) },
        orderBy: { date: "desc" },
        take: FETCH,
      });
      return rows.map((row) => ({ id: row.id, title: row.number, subtitle: space(row.supplierDoc, `${row.amount} ${row.currency}`) }));
    },
  },
  {
    module: "warehouse",
    label: "Склад",
    find: async (ctx, term) => {
      const rows = await prisma.warehouseStock.findMany({
        where: { tenantId: ctx.tenantId, OR: matchAny<Prisma.WarehouseStockWhereInput>(["material"], term) },
        orderBy: { material: "asc" },
        take: FETCH,
      });
      return rows.map((row) => ({ id: row.id, title: row.material, subtitle: `${row.quantity} ${row.unit}` }));
    },
  },
  {
    module: "assets",
    label: "Имущество",
    find: async (ctx, term) => {
      const rows = await prisma.asset.findMany({
        where: { tenantId: ctx.tenantId, OR: matchAny<Prisma.AssetWhereInput>(["name", "inventoryNo", "location"], term) },
        orderBy: { name: "asc" },
        take: FETCH,
      });
      return rows.map((row) => ({ id: row.id, title: row.name, subtitle: space(row.inventoryNo, row.location) }));
    },
  },
  {
    // Hits go to the registers, where the column reads «№ ПКО» / «№ РКО» and each type has its own list.
    module: "receipts",
    label: "Приходы (ПКО)",
    find: (ctx, term) => findCashOrder(ctx, term, "income"),
  },
  {
    module: "expenses",
    label: "Расходы (РКО)",
    find: (ctx, term) => findCashOrder(ctx, term, "expense"),
  },
  {
    module: "payroll",
    label: "Ведомости",
    find: findPayroll,
  },
  {
    module: "schedule",
    label: "График стройки",
    find: findSchedule,
  },
];

/**
 * One term across the tenant's own records. Each group answers only for a role that may view its section,
 * so the palette cannot leak a module the user is not allowed to open.
 */
@Injectable()
export class SearchService {
  async search(user: AuthUser, rawTerm: string): Promise<{ term: string; groups: SearchGroup[] }> {
    const term = (rawTerm ?? "").trim().slice(0, MAX_TERM);
    if (term.length < MIN_TERM) return { term, groups: [] };

    const allowed = await Promise.all(GROUPS.map((group) => may(user.tenantId, user.role, group.module, "view")));
    const runnable = GROUPS.filter((_, index) => allowed[index]);
    // Names of people live in the clients module, so every group that quotes one asks this before answering.
    const ctx: GroupContext = { tenantId: user.tenantId, canSeeClients: await may(user.tenantId, user.role, "clients", "view"), viewer: user };
    const results = await Promise.all(
      runnable.map(async (group): Promise<SearchGroup> => {
        const found = toPlain(await group.find(ctx, term));
        return { module: group.module, label: group.label, items: found.slice(0, PER_GROUP), truncated: found.length > PER_GROUP };
      }),
    );
    return { term, groups: results.filter((group) => group.items.length > 0) };
  }
}
