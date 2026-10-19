"use client";

import { formatMoney, licenseOf } from "@wedom/shared";
import { useDemo } from "@/lib/use-demo";
import {
  ActionLink,
  CARD_SHADOW,
  CtaBand,
  GRID_BG,
  MODULE_COUNT,
  Section,
  TextLink,
} from "@/features/marketing/frame";
import { ModuleExplorer } from "@/features/marketing/module-explorer";
import { ScheduleBuilder } from "@/features/marketing/schedule-builder";
import { CompaniesSlice, RolesSlice } from "@/features/marketing/companies-slice";
import {
  ContactsStrip,
  DemoOpenCards,
  DocumentsGrid,
  HomeNews,
  MigrationSteps,
} from "@/features/marketing/demo-pieces";

export default function HomePage() {
  const state = useDemo();
  const license = licenseOf(state);
  const cashOps = state.cashTx.filter((tx) => tx.status === "posted").length;

  return (
    <main data-wedom-home>
      <section className="border-b border-line bg-surface" style={{ backgroundImage: GRID_BG }}>
        <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
          <div className="min-w-0">
            <p className="wedom-rise text-[12px] font-medium uppercase tracking-[0.09em] text-muted">
              Учётная система для застройщиков Таджикистана
            </p>
            <h1 className="wedom-rise-2 mt-4 max-w-2xl text-[35px] text-ink md:text-[50px]">
              Весь дом на одних <em>цифрах</em>
            </h1>
            <p className="wedom-rise-3 mt-5 max-w-2xl text-[16px] leading-7 text-secondary md:text-[17px]">
              Шахматка продаж, договоры с графиками платежей, касса в долларах и сомони, склад и квартплата сданного
              дома. Одна база вместо таблиц Excel и кассовых тетрадей.
            </p>
            <div className="wedom-rise-4 mt-7 flex flex-wrap gap-2">
              <ActionLink href="/app/today">Открыть демо</ActionLink>
              <ActionLink href="/pricing" tone="secondary">
                Посчитать лицензию
              </ActionLink>
            </div>
            <p className="wedom-rise-5 mt-4 max-w-2xl text-[13px] leading-6 text-muted">
              <span className="text-secondary">Шахматка · Договоры · Касса · Склад · Квартплата · Отчёты</span>
              <span aria-hidden> / </span>
              ещё <span className="num">{MODULE_COUNT - 6}</span> разделов откроются в меню демо.
            </p>
            <p className="mt-1.5 max-w-2xl text-[13px] leading-6 text-secondary">
              Вход по почте сотрудника, пароль не нужен. Сломать демо нельзя: сохранять там нечего, расчёты настоящие.
            </p>
          </div>
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-6xl px-5 pt-9 md:pt-11">
          <div
            className="grid grid-cols-2 border border-line bg-surface sm:grid-cols-4"
            style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}
          >
            {(
              [
                ["Жилых комплексов", String(state.projects.length)],
                ["Квартир в системе", String(state.units.length)],
                ["Договоров", String(state.contracts.length)],
                ["Операций в кассе", String(cashOps)],
              ] as const
            ).map(([label, value], index) => (
              <div
                key={label}
                className={`min-w-0 p-4 md:p-5 ${
                  index === 0
                    ? "border-line border-r border-b sm:border-b-0"
                    : index === 1
                      ? "border-line border-b sm:border-b-0"
                      : index === 2
                        ? "border-r sm:border-r"
                        : ""
                }`}
              >
                <div className="num text-[34px] font-medium leading-none tracking-[-0.03em] text-ink md:text-[44px]">
                  {value}
                </div>
                <div className="mt-2 text-[13px] leading-5 text-secondary">{label}</div>
              </div>
            ))}
          </div>
          <p className="mt-2.5 max-w-2xl text-[13px] leading-6 text-secondary">
            Цифры демо-стенда, а не маркетинг: считаются из тех же данных, которые откроются вам в программе.
          </p>
        </div>
      </section>

      <Section
        title={`${MODULE_COUNT} модулей, и все входят в цену`}
        intro="Отдельной платы за модуль нет и не будет: она означала бы, что вы платите за разговоры о том, какие модули вам считать. Администратор включает компании те разделы, которыми она пользуется, на счёт это не влияет."
        band
      >
        <ModuleExplorer />
      </Section>

      <Section
        title="Одно число: в договоре, в кассе и в отчёте"
        intro="Ползунки справа считают по той же формуле, что и договор в демо: поставьте цену и срок, график построится сам."
      >
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_520px] lg:items-start lg:gap-10">
          <div className="max-w-xl min-w-0">
            <p className="text-[15px] leading-7 text-secondary">
              План и факт по договору, отклонение от графика, остаток и просрочка считаются в одном расчёте. То же число
              печатается в договоре, его видит кассир при приёме денег и берёт отчёт за месяц.
            </p>
            <ul className="mt-5 border border-line bg-surface" style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}>
              {[
                ["Договор", "Печатается с графиком платежей и остатком на дату печати."],
                ["Касса", "При приёме взноса кассир видит ближайший платёж и отклонение по договору."],
                ["Отчёт", "Должники собираются из тех же строк, без пересчёта руками."],
              ].map(([title, text], index) => (
                <li key={title} className={`flex gap-3.5 p-4 ${index > 0 ? "border-t border-line" : ""}`}>
                  <span className="num mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center border border-tint-line bg-tint text-[12px] text-navy" style={{ borderRadius: 4 }}>
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[14px] font-medium text-ink">{title}</div>
                    <p className="mt-0.5 text-[13px] leading-6 text-secondary">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-4">
              <TextLink href="/installments">Как считается график и отклонение</TextLink>
            </div>
          </div>
          <div className="min-w-0">
            <ScheduleBuilder />
          </div>
        </div>
      </Section>

      <Section
        title="Несколько ООО и жилых комплексов в одном окне"
        intro="Жилых комплексов столько, сколько нужно: комплекс не входит в счёт, потому что тариф считает квартиры, а не дома. Если фирм несколько, переключение между ними прямо в программе, тем же селектором в углу."
        band
      >
        <CompaniesSlice />
      </Section>

      <Section title="Документы из системы, а не из папки" split>
        <div className="min-w-0">
          <DocumentsGrid />
        </div>
      </Section>

      <Section
        title="Каждый видит своё"
        intro="Права выдаются по роли и по жилому комплексу. Меню подстраивается под роль, лишние разделы не мешают и не подсказывают чужие цифры."
        band
      >
        <RolesSlice />
      </Section>

      <Section
        title="Не верьте на слово, откройте"
        intro="По адресам ниже работает та же программа, что и у застройщиков, только компания в ней вымышленная. Регистрации нет, заявку оставлять не нужно, сломать нельзя."
      >
        <DemoOpenCards />
      </Section>

      <Section
        title="Переезд с таблиц: наша работа, а не ваша"
        intro="Смену программы откладывают не из-за цены, а из-за накопленного: шахматка в Excel, договоры в папке, платежи в тетради. Переносить это вручную никто не станет, поэтому переносим мы."
        band
        split
      >
        <div className="min-w-0">
          <MigrationSteps />
          <div className="mt-3">
            <TextLink href="/pricing">Подробно про подключение и цену</TextLink>
          </div>
        </div>
      </Section>

      <Section title="Один тариф на всех, без полос и порогов">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-start lg:gap-10">
          <div className="max-w-xl min-w-0">
            <div className="flex items-baseline gap-3">
              <span className="num text-[56px] font-medium leading-none tracking-[-0.03em] text-ink">{license.pricePerUnit}</span>
              <span className="text-[15px] leading-6 text-secondary">
                сомони в год
                <br />
                за одну квартиру в строящемся блоке
              </span>
            </div>
            <p className="mt-5 text-[15px] leading-7 text-secondary">
              Квартиры сданного блока стоят <span className="num">0</span> навсегда: платите за то, что строится и
              продаётся. В демо сдан ЖК Пример, поэтому его <span className="num">{license.commissionedUnits}</span> квартир
              в расчёт не попадают: расчёт <span className="num">{formatMoney(license.calculated, "TJS")}</span>, к оплате{" "}
              <span className="num">{formatMoney(license.annual, "TJS")}</span>.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <ActionLink href="/pricing">Посчитать свою цену</ActionLink>
              <ActionLink href="/pricing-details" tone="secondary">
                Разбор на примерах
              </ActionLink>
            </div>
          </div>
          <dl className="min-w-0 border border-line bg-surface text-[14px]" style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}>
            {[
              ["Квартир в стройке в демо", String(license.activeUnits)],
              ["Минимальный счёт за год", formatMoney(license.minimum, "TJS")],
              ["Внедрение, один раз", formatMoney(5900, "TJS")],
              ["Сотрудники и модули", "включены, без доплаты"],
            ].map(([label, value], index) => (
              <div key={label} className={`flex items-center justify-between gap-4 px-5 py-3.5 ${index > 0 ? "border-t border-line" : ""}`}>
                <dt className="min-w-0 text-secondary">{label}</dt>
                <dd className="num shrink-0 font-medium text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Section>

      <Section title="Новости" intro="Что изменилось и где это посмотреть в демо." band>
        <HomeNews />
        <div className="mt-4">
          <TextLink href="/changelog">Все новости журнала</TextLink>
        </div>
      </Section>

      <Section title="Остались вопросы: позвоните или напишите">
        <ContactsStrip />
      </Section>

      <CtaBand title="Откройте демо прямо сейчас" text="Демо заполнено тремя ЖК: вход по почте сотрудника, пароль не нужен.">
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
