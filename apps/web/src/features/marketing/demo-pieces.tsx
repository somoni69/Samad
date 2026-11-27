import { RELEASES, formatDate, telHref, whatsappHref } from "@wedom/shared";
import { ActionLink, Icon, IconTile, TextLink, type IconName } from "@/features/marketing/frame";
import { CopyPhone } from "@/features/marketing/chrome";

export const DEMO_PHONE = "+992 07 079 77 88";
export const TELEGRAM_URL = "https://t.me/wedom_demo";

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
      <div className="grid gap-x-14 border-b border-line md:grid-cols-2">
        {DOCUMENTS.map((item) => (
          <div key={item.title}>
            <div className="flex gap-4 border-t border-line py-5">
              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center text-accent">
                <Icon name={item.icon} size={20} />
              </span>
              <div className="min-w-0">
                <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-ink">{item.title}</h3>
                <p className="mt-1.5 text-[15px] leading-7 text-secondary">{item.text}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5">
        <p className="max-w-[70ch] text-[14px] leading-6 text-muted">
          Паспорт клиента заполняется из вставленного текста скана: серия, номер и дата выдачи падают в карточку без
          ручного ввода. Распознавание по фотографии честно не обещаем: нужен подключённый сервис, его пока нет.
        </p>
      </div>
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
      <ol className="grid gap-x-12 gap-y-8 md:grid-cols-3">
        {MIGRATION.map((step, index) => (
          <li key={step.title} className="min-w-0 border-t border-strong pt-5">
            <div>
              <div className="num text-[13px] text-accent">{String(index + 1).padStart(2, "0")}</div>
              <h3 className="mt-3 text-[18px] font-semibold tracking-[-0.012em] text-ink">{step.title}</h3>
              <p className="mt-2 text-[15px] leading-7 text-secondary">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-6">
        <p className="max-w-[70ch] text-[14px] leading-6 text-muted">
          Перенос входит в подключение: <span className="num text-secondary">5 900 с.</span> один раз. Дальше вы платите
          только годовую лицензию.
        </p>
      </div>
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
    <div className="grid gap-x-10 md:grid-cols-2">
      {DEMO_LINKS.map((item, index) => {
        const featured = index === 0;
        return (
          <div key={item.href} className={featured ? "md:col-span-2" : ""}>
            <a
              href={item.href}
              className={`group flex min-h-11 min-w-0 flex-col border-t border-strong py-5 transition-colors duration-[180ms] ease-out hover:border-ink ${
                featured ? "md:flex-row md:items-center md:justify-between md:gap-8" : ""
              }`}
            >
              <span className={`min-w-0 ${featured ? "md:max-w-xl" : ""}`}>
                <span className="flex items-center justify-between gap-3">
                  <span className={`${featured ? "text-[19px]" : "text-[16px]"} font-semibold tracking-[-0.01em] text-ink transition-colors duration-[180ms] group-hover:text-accent`}>{item.title}</span>
                  <Icon name="arrow" size={featured ? 18 : 16} className="shrink-0 text-muted transition-transform duration-[180ms] ease-out group-hover:translate-x-1" />
                </span>
                <span className={`mt-1.5 block text-[15px] leading-7 text-secondary ${featured ? "md:text-[16px]" : ""}`}>{item.text}</span>
              </span>
              <span className="num mt-2 shrink-0 text-[12px] text-muted md:mt-0">{item.href}</span>
            </a>
          </div>
        );
      })}
    </div>
  );
}

/* Контакты перед подвалом: телефон копируется одним нажатием. */

const CONTACTS: { icon: IconName; label: string; value: string; href: string; mono?: boolean }[] = [
  { icon: "chat", label: "WhatsApp", value: DEMO_PHONE, href: whatsappHref(DEMO_PHONE), mono: true },
  { icon: "send", label: "Telegram", value: "@wedom_demo", href: TELEGRAM_URL },
];

export function ContactsStrip() {
  return (
    <div>
      <div className="grid gap-x-8 sm:grid-cols-3">
        <div>
          <div className="flex min-h-11 min-w-0 items-center gap-3.5 border-t border-strong py-4">
            <IconTile name="phone" />
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] text-secondary">Телефон</span>
              <a href={telHref(DEMO_PHONE)} className="num mt-0.5 block truncate text-[16px] text-ink transition-colors duration-[180ms] ease-out hover:text-accent">
                {DEMO_PHONE}
              </a>
            </span>
            <CopyPhone phone={DEMO_PHONE} />
          </div>
        </div>
        {CONTACTS.map((contact) => (
          <div key={contact.label}>
            <a
              href={contact.href}
              className="group flex min-h-11 min-w-0 items-center gap-3.5 border-t border-strong py-4 transition-colors duration-[180ms] ease-out hover:border-ink"
            >
              <IconTile name={contact.icon} />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] text-secondary">{contact.label}</span>
                <span className={`mt-0.5 block truncate text-[16px] text-ink transition-colors duration-[180ms] group-hover:text-accent ${contact.mono ? "num" : ""}`}>{contact.value}</span>
              </span>
              <Icon name="arrow" size={16} className="shrink-0 text-muted transition-transform duration-[180ms] ease-out group-hover:translate-x-1" />
            </a>
          </div>
        ))}
      </div>
      <div className="mt-3">
        <p className="text-[13px] leading-6 text-secondary">
          Это контакты демо-стенда, не карточка зарегистрированной компании: ИНН и юридический адрес здесь не публикуются.
        </p>
      </div>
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
    <div className="grid gap-x-10 gap-y-2 md:grid-cols-2">
      {news.map((entry) => {
        const extra = NEWS_LINKS[entry.version];
        return (
          <div key={entry.version} className="h-full">
            <article className="flex h-full min-w-0 flex-col border-t border-strong py-5">
              <div className="flex items-baseline gap-3">
                <span className="num text-[13px] text-muted">{formatDate(entry.date)}</span>
                <span className="num border border-line px-2 py-0.5 text-[11px] text-secondary">
                  {entry.version}
                </span>
              </div>
              <h3 className="mt-2 text-[18px] font-semibold tracking-[-0.01em] text-ink">{entry.title}</h3>
              <ul className="mt-2 space-y-1.5">
                {entry.points.map((point) => (
                  <li key={point} className="flex gap-2.5 text-[15px] leading-7 text-secondary">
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
          </div>
        );
      })}
    </div>
  );
}

/** Компактный призыв под списком: заголовок слева, кнопка справа. */
export function SectionCta({ title, href, label }: { title: string; href: string; label: string }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <ActionLink href={href}>{label}</ActionLink>
      <span className="text-[13px] text-secondary">{title}</span>
    </div>
  );
}
