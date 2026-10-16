import type { Metadata } from "next";
import { ASSISTANT_STEPS, telHref, whatsappHref } from "@wedom/shared";
import { ActionLink, MarketingHero, Section, Sheet, SplitItem, SplitList, TextLink } from "@/features/marketing/frame";

export const metadata: Metadata = {
  title: "О нас",
  description: "WeDom: учёт застройщика от таблиц Excel до одной базы. Демо-контакты стенда.",
};

const DEMO_PHONE = "+992 91 700 10 01";

const ROLES = [
  ["Разбор таблиц", "Сверяет Excel с шахматкой: подъезд, этаж, номер, площадь, цена, валюта."],
  ["Печатные формы", "Подключает шаблон договора и квитанции, который принёс застройщик."],
  ["Роли доступа", "Директор, бухгалтер, кассир, менеджер, снабженец, кладовщик, прораб, управляющий."],
  ["Первые недели", "Смотрит, где сотрудники расходятся с регламентом, на демо-объектах Худжанда."],
] as const;

export default function AboutPage() {
  return (
    <main>
      <MarketingHero
        title="О продукте"
        lead="WeDom собирает шахматку, договоры, кассу в сомони и долларах, стройку и квартплату сданного дома в одну базу."
        actions={
          <>
            <ActionLink href="/app/today">Открыть демо</ActionLink>
            <ActionLink href="/app/assistant" tone="secondary">
              Порядок запуска
            </ActionLink>
          </>
        }
      />
      <Section title="От таблиц к одной базе">
        <div className="max-w-2xl space-y-3 text-[14px] leading-6 text-secondary">
          <p>Отдел продаж держал шахматку в Excel. Бухгалтер собирал взносы в другом файле. Курс доллара жил в переписке.</p>
          <p>Прораб вёл остатки материалов отдельно. После сдачи дома заявки жильцов оставались в чате.</p>
          <p>WeDom держит помещение, договор, кассу, склад, график стройки и квартплату вместе. Это самостоятельный продукт. Чужие реквизиты и чужой ИНН здесь не публикуются.</p>
        </div>
      </Section>
      <Section title="Порядок запуска" intro="Тот же чек-лист, что открывается в помощнике демо." band>
        <SplitList>
          {ASSISTANT_STEPS.map((step, index) => (
            <SplitItem key={step.title}>
              <div className="num text-[12px] text-muted">{String(index + 1).padStart(2, "0")}</div>
              <h3 className="mt-1 text-[14px] font-medium text-ink">{step.title}</h3>
              <p className="mt-2 text-[14px] leading-6 text-secondary">{step.text}</p>
            </SplitItem>
          ))}
        </SplitList>
        <div className="mt-4">
          <TextLink href="/app/assistant">Открыть помощник в демо</TextLink>
        </div>
      </Section>
      <Section title="Команда внедрения" intro="Запуск описан по ролям. Имена сотрудников на сайте не публикуются.">
        <Sheet>
          <table className="w-full text-left text-[13px]">
            <thead className="bg-subtle text-[12px] font-medium text-secondary">
              <tr>
                <th className="h-9 px-2 font-medium">Функция</th>
                <th className="h-9 px-2 font-medium">Работа на старте</th>
              </tr>
            </thead>
            <tbody>
              {ROLES.map(([role, work]) => (
                <tr key={role} className="border-t border-line">
                  <td className="h-9 px-2 font-medium text-ink">{role}</td>
                  <td className="px-2 py-2 leading-5 text-secondary">{work}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Sheet>
      </Section>
      <Section title="Демо-контакты" band>
        <Sheet>
          <table className="w-full text-left text-[13px]">
            <tbody>
              <tr>
                <th className="h-9 px-2 text-left font-normal text-secondary">Telegram</th>
                <td className="px-2">
                  <a className="inline-flex min-h-11 items-center text-navy md:min-h-0" href="https://t.me/wedom_demo">
                    @wedom_demo
                  </a>
                </td>
              </tr>
              <tr className="border-t border-line">
                <th className="h-9 px-2 text-left font-normal text-secondary">Телефон</th>
                <td className="num px-2">
                  <a className="inline-flex min-h-11 items-center text-navy md:min-h-0" href={telHref(DEMO_PHONE)}>
                    {DEMO_PHONE}
                  </a>
                </td>
              </tr>
              <tr className="border-t border-line">
                <th className="h-9 px-2 text-left font-normal text-secondary">WhatsApp</th>
                <td className="num px-2">
                  <a className="inline-flex min-h-11 items-center text-navy md:min-h-0" href={whatsappHref(DEMO_PHONE)}>
                    {DEMO_PHONE}
                  </a>
                </td>
              </tr>
            </tbody>
          </table>
        </Sheet>
        <p className="mt-4 max-w-2xl text-[14px] leading-6 text-secondary">
          Это контакты демо-стенда, не карточка зарегистрированной компании. ИНН и юридический адрес здесь не указаны.
        </p>
      </Section>
    </main>
  );
}
