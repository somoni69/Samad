import { telHref, whatsappHref } from "@wedom/shared";
import { ActionLink, Icon, IconTile, type IconName } from "@/features/marketing/frame";
import { CopyPhone } from "@/features/marketing/chrome";

export const SALES_PHONE = "+992 07 079 77 88";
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

/* Контакты перед подвалом: телефон копируется одним нажатием. */

const CONTACTS: { icon: IconName; label: string; value: string; href: string; mono?: boolean }[] = [
  { icon: "chat", label: "WhatsApp", value: SALES_PHONE, href: whatsappHref(SALES_PHONE), mono: true },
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
              <a href={telHref(SALES_PHONE)} className="num mt-0.5 block truncate text-[16px] text-ink transition-colors duration-[180ms] ease-out hover:text-accent">
                {SALES_PHONE}
              </a>
            </span>
            <CopyPhone phone={SALES_PHONE} />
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
          Это контакты отдела продаж Samad: ИНН и юридический адрес здесь не публикуются.
        </p>
      </div>
    </div>
  );
}

/* Новости на главной: две свежие записи журнала. */

/** Компактный призыв под списком: заголовок слева, кнопка справа. */
export function SectionCta({ title, href, label }: { title: string; href: string; label: string }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <ActionLink href={href}>{label}</ActionLink>
      <span className="text-[13px] text-secondary">{title}</span>
    </div>
  );
}
