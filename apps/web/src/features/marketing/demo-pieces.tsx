import type { ReactNode } from "react";
import { Badge, type BadgeTone } from "@wedom/ui";
import { RELEASES, formatDate, formatMoney, telHref, whatsappHref } from "@wedom/shared";
import { ActionLink, CARD_SHADOW, Icon, IconTile, TextLink, type IconName } from "@/features/marketing/frame";

export const DEMO_PHONE = "+992 91 700 10 01";
export const TELEGRAM_URL = "https://t.me/wedom_demo";

/* Одно число: учебный график по образцу договора. Значения считаются в коде, а не переписаны руками. */

const ONE_NUMBER = {
  plan: 12000,
  firstDue: "2026-05-10",
  months: 7,
  paidByMonth: [12000, 12000, 5000, 0, 0, 0] as number[],
  today: "2026-10-15",
};

type OneNumberRow = {
  date: string;
  plan: number;
  paid: number;
  remaining: number;
  status: "paid" | "partial" | "overdue" | "pending";
};

function oneNumberRows() {
  const { plan, firstDue, months, paidByMonth, today } = ONE_NUMBER;
  const total = plan * months;
  const rows: OneNumberRow[] = [];
  let remaining = total;
  for (let index = 0; index < months; index += 1) {
    const due = monthShift(firstDue, index);
    const paid = paidByMonth[index] ?? 0;
    remaining = remaining - paid;
    let status: OneNumberRow["status"];
    if (due > today) status = "pending";
    else if (paid >= plan) status = "paid";
    else if (paid > 0) status = "partial";
    else status = "overdue";
    rows.push({ date: due, plan, paid, remaining, status });
  }
  const overdue = rows
    .filter((row) => row.status === "overdue" || row.status === "partial")
    .reduce((sum, row) => sum + (row.plan - row.paid), 0);
  return { rows, total, overdue };
}

function monthShift(iso: string, months: number) {
  const [year, month, day] = iso.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1 + months, day));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

const ONE_NUMBER_STATUS: Record<OneNumberRow["status"], { label: string; tone: BadgeTone }> = {
  paid: { label: "Оплачен", tone: "sold" },
  partial: { label: "Частично", tone: "reserved" },
  overdue: { label: "Просрочен", tone: "overdue" },
  pending: { label: "Ожидается", tone: "neutral" },
};

export function OneNumberDemo() {
  const { rows, overdue } = oneNumberRows();
  return (
    <div>
      <div className="border border-line bg-surface" style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}>
        <div className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3">
          <span className="text-[13px] font-medium text-ink">График погашения · договор 14/2026</span>
          <span className="text-[12px] text-muted">учебный пример, не строка из базы</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-[13px]">
            <thead className="bg-subtle text-[12px] font-medium text-secondary">
              <tr>
                {["Дата", "План", "Факт", "Остаток", "Статус"].map((cell) => (
                  <th key={cell} className="h-9 px-3 font-medium">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.date}
                  className="border-t border-line"
                  style={
                    row.status === "overdue" || row.status === "partial"
                      ? { background: "#FEE2E2", boxShadow: "inset 2px 0 0 #B91C1C" }
                      : undefined
                  }
                >
                  <td className="num h-9 px-3">{formatDate(row.date)}</td>
                  <td className="num px-3">{formatMoney(row.plan, "TJS")}</td>
                  <td className="num px-3">{formatMoney(row.paid, "TJS")}</td>
                  <td className="num px-3">{formatMoney(row.remaining, "TJS")}</td>
                  <td className="px-3">
                    <Badge tone={ONE_NUMBER_STATUS[row.status].tone}>{ONE_NUMBER_STATUS[row.status].label}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="mt-3 max-w-2xl text-[14px] leading-6 text-secondary">
        Просрочка <span className="num font-medium text-ink">{formatMoney(overdue, "TJS")}</span> считается в одном
        расчёте: её же видит кассир при приёме денег, её же печатает отчёт по должникам. Сверять три таблицы не нужно,
        потому что источник один.
      </p>
    </div>
  );
}

/* Документы, которые печатаются из системы. */

const DOCUMENTS: { icon: IconName; title: string; text: string }[] = [
  { icon: "doc", title: "Договор", text: "По шаблону застройщика: объект заперт за сделкой, график и остаток подставляются на дату печати." },
  { icon: "wallet", title: "ПКО и РКО", text: "Ордер печатается из кассы: сумма, счёт, контрагент, остаток после операции и подписи." },
  { icon: "receipt", title: "Квитанция ЖКХ", text: "Из строки оплаты сданного дома: период, площадь, тариф, начислено и оплачено." },
  { icon: "box", title: "Требование-накладная", text: "Печатается из заявки на склад: позиции, количество и сумма по средней цене остатка." },
  { icon: "table", title: "Журнал кассы", text: "За любой период, с итогом по обеим валютам и ликвидированными строками в том же журнале." },
  { icon: "bars", title: "Акт сверки", text: "По контрагенту и месяцу: поставки, оплаты и остаток задолженности на дату." },
];

export function DocumentsGrid() {
  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {DOCUMENTS.map((item) => (
          <div key={item.title} className="flex gap-3.5 border border-line bg-surface p-4" style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}>
            <IconTile name={item.icon} />
            <div className="min-w-0">
              <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-ink">{item.title}</h3>
              <p className="mt-1 text-[13px] leading-6 text-secondary">{item.text}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 max-w-2xl text-[13px] leading-6 text-secondary">
        Паспорт клиента заполняется из вставленного текста скана: серия, номер и дата выдачи падают в карточку без ручного
        ввода. Распознавание по фотографии честно не обещаем: нужен подключённый сервис, его пока нет.
      </p>
    </div>
  );
}

/* Переезд с таблиц. */

const MIGRATION: { title: string; text: string }[] = [
  {
    title: "Присылаете то, что есть",
    text: "Шахматка в Excel, список договоров, платежи в тетради: в каком виде ведёте, в таком и присылайте. Приводить к формату не нужно, разбираемся сами.",
  },
  {
    title: "Компанию заводим за вас",
    text: "ЖК, блоки, подъезды, помещения, клиенты и договоры с графиками оказываются в системе заполненными. Остаётся сверить остатки, а не набирать их заново.",
  },
  {
    title: "Настраиваем под ваши бланки",
    text: "Договоры и ордера печатаются по вашим шаблонам, права раздаются по ролям и комплексам. Дальше администратор компании справляется сам.",
  },
];

export function MigrationSteps() {
  return (
    <div>
      <ol className="grid gap-3 md:grid-cols-3">
        {MIGRATION.map((step, index) => (
          <li key={step.title} className="flex gap-3.5 border border-line bg-surface p-4" style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}>
            <span className="num inline-flex h-9 w-9 shrink-0 items-center justify-center border border-tint-line bg-tint text-[14px] text-navy" style={{ borderRadius: 4 }}>
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{step.title}</h3>
              <p className="mt-1 text-[13px] leading-6 text-secondary">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 max-w-2xl text-[13px] leading-6 text-secondary">
        Перенос входит в подключение: <span className="num">5 900 с.</span> один раз. Дальше вы платите только годовую
        лицензию.
      </p>
    </div>
  );
}

/* Не верьте на слово, откройте. */

const DEMO_LINKS: { href: string; title: string; text: string }[] = [
  { href: "/app/today", title: "Сводка компании", text: "Дела, касса, продажи по блокам, платежи за месяц и заявки склада на одном экране." },
  { href: "/app/chess", title: "Шахматка и договоры", text: "Квартиры по статусам, бронь и договор из свободной ячейки, график по договору." },
  { href: "/lk", title: "Кабинет покупателя", text: "Остаток долга, дата ближайшего взноса и ход стройки, как их видит клиент." },
];

export function DemoOpenCards() {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {DEMO_LINKS.map((item, index) => {
        const featured = index === 0;
        return (
          <a
            key={item.href}
            href={item.href}
            className={`group wedom-hover-lift flex min-h-11 min-w-0 border border-line bg-surface p-4 transition-colors duration-[120ms] ease-out hover:border-navy md:p-5 ${
              featured ? "flex-col md:col-span-2 md:flex-row md:items-center md:justify-between md:gap-8" : "flex-col"
            }`}
            style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}
          >
            <span className={`min-w-0 ${featured ? "md:max-w-xl" : ""}`}>
              <span className={`flex items-center justify-between gap-3 ${featured ? "" : ""}`}>
                <span className={`${featured ? "text-[17px]" : "text-[15px]"} font-semibold tracking-[-0.01em] text-ink`}>{item.title}</span>
                <Icon name="arrow" size={featured ? 18 : 16} className="shrink-0 text-muted transition-transform duration-[120ms] ease-out group-hover:translate-x-0.5" />
              </span>
              <span className={`mt-1.5 block text-[13px] leading-6 text-secondary ${featured ? "md:text-[14px]" : ""}`}>{item.text}</span>
            </span>
            <span className="num mt-2 shrink-0 text-[12px] text-muted md:mt-0">{item.href}</span>
          </a>
        );
      })}
    </div>
  );
}

/* Контакты перед подвалом. */

const CONTACT_ICONS: { icon: IconName; label: string; value: string; href: string; mono?: boolean }[] = [
  { icon: "phone", label: "Телефон", value: DEMO_PHONE, href: telHref(DEMO_PHONE), mono: true },
  { icon: "chat", label: "WhatsApp", value: DEMO_PHONE, href: whatsappHref(DEMO_PHONE), mono: true },
  { icon: "send", label: "Telegram", value: "@wedom_demo", href: TELEGRAM_URL },
];

export function ContactsStrip() {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {CONTACT_ICONS.map((contact) => (
        <a
          key={contact.label}
          href={contact.href}
          className="group wedom-hover-lift flex min-h-11 min-w-0 items-center gap-3.5 border border-line bg-surface p-4 transition-colors duration-[120ms] ease-out hover:border-navy"
          style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}
        >
          <IconTile name={contact.icon} />
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] text-secondary">{contact.label}</span>
            <span className={`mt-0.5 block truncate text-[15px] text-navy ${contact.mono ? "num" : ""}`}>{contact.value}</span>
          </span>
          <Icon name="arrow" size={16} className="shrink-0 text-muted transition-transform duration-[120ms] ease-out group-hover:translate-x-0.5" />
        </a>
      ))}
      <p className="text-[13px] leading-6 text-secondary sm:col-span-3">
        Это контакты демо-стенда, не карточка зарегистрированной компании: ИНН и юридический адрес здесь не публикуются.
      </p>
    </div>
  );
}

/* Новости на главной: две свежие записи журнала. */

const NEWS_LINKS: Record<string, { href: string; link: string }> = {
  "0.9.4": { href: "/app/rules", link: "Открыть правила в демо" },
  "0.9.2": { href: "/app/chess", link: "Открыть шахматку в демо" },
  "0.9.0": { href: "/app/cashbox", link: "Открыть кассу в демо" },
};

export function HomeNews() {
  const news = [...RELEASES].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2);
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {news.map((entry) => {
        const extra = NEWS_LINKS[entry.version];
        return (
          <article key={entry.version} className="flex min-w-0 flex-col border border-line bg-surface p-5" style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}>
            <div className="flex items-baseline gap-3">
              <span className="num text-[13px] text-muted">{formatDate(entry.date)}</span>
              <span className="num border border-line bg-canvas px-2 py-0.5 text-[12px] text-secondary" style={{ borderRadius: 4 }}>
                {entry.version}
              </span>
            </div>
            <h3 className="mt-2 text-[16px] font-semibold tracking-[-0.01em] text-ink">{entry.title}</h3>
            <ul className="mt-2 space-y-1.5">
              {entry.points.map((point) => (
                <li key={point} className="flex gap-2.5 text-[14px] leading-6 text-secondary">
                  <span className="mt-3 h-px w-3 shrink-0 bg-strong" aria-hidden />
                  {point}
                </li>
              ))}
            </ul>
            {extra ? (
              <div className="mt-3">
                <TextLink href={extra.href}>{extra.link}</TextLink>
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}

export function SectionCta({ title, href, label }: { title: string; href: string; label: string }): ReactNode {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <ActionLink href={href}>{label}</ActionLink>
      <span className="text-[13px] text-secondary">{title}</span>
    </div>
  );
}
