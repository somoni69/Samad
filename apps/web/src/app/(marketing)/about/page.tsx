import type { Metadata } from "next";
import { ASSISTANT_STEPS, NAV_GROUPS, telHref, whatsappHref } from "@wedom/shared";
import { ActionLink, CARD_SHADOW, Card, CardGrid, CtaBand, Icon, IconTile, MODULE_COUNT, MarketingHero, Section, TextLink, type IconName } from "@/features/marketing/frame";

export const metadata: Metadata = {
  title: "О нас",
  description: "WeEstate: учёт застройщика от таблиц Excel до одной базы. Демо-контакты стенда.",
};

const DEMO_PHONE = "+992 91 700 10 01";

const ROLE_ICON: IconName[] = ["table", "doc", "lock", "users"];

const ROLES = [
  ["Разбор таблиц", "Сверяет Excel с шахматкой: подъезд, этаж, номер, площадь, цена, валюта."],
  ["Печатные формы", "Подключает шаблон договора и квитанции, который принёс застройщик."],
  ["Роли доступа", "Директор, бухгалтер, кассир, менеджер, снабженец, кладовщик, прораб, управляющий."],
  ["Первые недели", "Смотрит, где сотрудники расходятся с регламентом, на демо-объектах Худжанда."],
] as const;

const PRINCIPLES: { icon: IconName; title: string; text: string }[] = [
  { icon: "layers", title: "Одна база", text: "Помещение, договор, касса, склад, график стройки и квартплата хранятся вместе." },
  { icon: "shield", title: "Самостоятельный продукт", text: "Чужие реквизиты и чужой ИНН здесь не публикуются." },
  { icon: "users", title: "Роли вместо имён", text: "Запуск описан по ролям. Имена сотрудников на сайте не публикуются." },
];

const WAS = [
  "Отдел продаж держал шахматку в Excel.",
  "Бухгалтер собирал взносы в другом файле.",
  "Курс доллара жил в переписке.",
  "Прораб вёл остатки материалов отдельно.",
  "После сдачи дома заявки жильцов оставались в чате.",
];

const CONTACTS: { icon: IconName; label: string; value: string; href: string; mono?: boolean }[] = [
  { icon: "send", label: "Telegram", value: "@wedom_demo", href: "https://t.me/wedom_demo" },
  { icon: "phone", label: "Телефон", value: DEMO_PHONE, href: telHref(DEMO_PHONE), mono: true },
  { icon: "chat", label: "WhatsApp", value: DEMO_PHONE, href: whatsappHref(DEMO_PHONE), mono: true },
];

export default function AboutPage() {
  return (
    <main>
      <MarketingHero
        title="О продукте"
        lead="WeEstate собирает шахматку, договоры, кассу в сомони и долларах, стройку и квартплату сданного дома в одну базу."
        actions={
          <>
            <ActionLink href="/app/today">Открыть демо</ActionLink>
            <ActionLink href="/app/assistant" tone="secondary">
              Порядок запуска
            </ActionLink>
          </>
        }
        aside={
          <dl className="grid grid-cols-2 gap-px overflow-hidden border border-line bg-line" style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}>
            {[
              ["Модулей", String(MODULE_COUNT)],
              ["Контуров учёта", String(NAV_GROUPS.length)],
              ["Валюты кассы", "USD · TJS"],
              ["Ролей доступа", "8"],
            ].map(([label, value]) => (
              <div key={label} className="bg-surface px-5 py-5">
                <dt className="text-[12px] text-secondary">{label}</dt>
                <dd className="num mt-1 text-[26px] font-medium leading-none tracking-[-0.02em] text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        }
      />
      <Section title="Принципы">
        <CardGrid cols={3}>
          {PRINCIPLES.map((item) => (
            <Card key={item.title}>
              <IconTile name={item.icon} />
              <h3 className="mt-4 text-[16px] font-semibold tracking-[-0.01em] text-ink">{item.title}</h3>
              <p className="mt-2 text-[14px] leading-6 text-secondary">{item.text}</p>
            </Card>
          ))}
        </CardGrid>
      </Section>
      <Section title="От таблиц к одной базе" band>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="border border-line bg-canvas p-5" style={{ borderRadius: 6 }}>
            <div className="text-[13px] font-medium text-secondary">Было</div>
            <ul className="mt-3 space-y-2.5 text-[14px] leading-6 text-secondary">
              {WAS.map((line) => (
                <li key={line} className="flex gap-2.5">
                  <span className="mt-3 h-px w-3 shrink-0 bg-strong" aria-hidden />
                  {line}
                </li>
              ))}
            </ul>
          </div>
          <div className="border border-tint-line bg-tint p-5" style={{ borderRadius: 6 }}>
            <div className="text-[13px] font-medium text-navy">Стало</div>
            <p className="mt-3 text-[15px] leading-7 text-ink">
              WeEstate держит помещение, договор, кассу, склад, график стройки и квартплату вместе. Это самостоятельный продукт. Чужие реквизиты и чужой ИНН здесь не публикуются.
            </p>
          </div>
        </div>
      </Section>
      <Section title="Порядок запуска" intro="Тот же чек-лист, что открывается в помощнике демо." split>
        <ol className="border border-line bg-surface" style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}>
          {ASSISTANT_STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-4 border-b border-line p-4 last:border-b-0 md:p-5">
              <span className="num inline-flex h-8 w-8 shrink-0 items-center justify-center border border-tint-line bg-tint text-[13px] text-navy" style={{ borderRadius: 6 }}>
                {String(index + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0">
                <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{step.title}</h3>
                <p className="mt-1 text-[14px] leading-6 text-secondary">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-3">
          <TextLink href="/app/assistant">Открыть помощник в демо</TextLink>
        </div>
      </Section>
      <Section title="Команда внедрения" intro="Запуск описан по ролям. Имена сотрудников на сайте не публикуются." band>
        <CardGrid cols={2}>
          {ROLES.map(([role, work], index) => (
            <Card key={role}>
              <div className="flex gap-4">
                <IconTile name={ROLE_ICON[index] ?? "users"} />
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{role}</h3>
                  <p className="mt-1 text-[14px] leading-6 text-secondary">{work}</p>
                </div>
              </div>
            </Card>
          ))}
        </CardGrid>
      </Section>
      <Section title="Демо-контакты">
        <CardGrid cols={3}>
          {CONTACTS.map((contact) => (
            <a
              key={contact.label}
              href={contact.href}
              className="group flex min-h-11 min-w-0 items-center gap-4 border border-line bg-surface p-5 transition-colors duration-[120ms] ease-out hover:border-navy"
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
        </CardGrid>
        <p className="mt-4 max-w-2xl text-[14px] leading-6 text-secondary">
          Это контакты демо-стенда, не карточка зарегистрированной компании. ИНН и юридический адрес здесь не указаны.
        </p>
      </Section>
      <CtaBand title="Откройте демо" text="Демо заполнено объектами: вход по почте сотрудника, пароль показан на странице входа.">
        <ActionLink href="/app/today" tone="inverse">
          Открыть демо
        </ActionLink>
        <ActionLink href="/pricing" tone="outline-inverse">
          Посмотреть тариф
        </ActionLink>
      </CtaBand>
    </main>
  );
}