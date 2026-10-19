"use client";

import { formatMoney, licenseOf } from "@wedom/shared";
import { useDemo } from "@/lib/use-demo";
import {
  ActionLink,
  CARD_SHADOW,
  CornerTicks,
  CtaBand,
  GRID_BG,
  MODULE_COUNT,
  Section,
  TextLink,
} from "@/features/marketing/frame";
import { Counter } from "@/features/marketing/motion";
import { ChessHero } from "@/features/marketing/chess-hero";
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
  const parkA = state.blocks.find((block) => block.id === "blk-park-a");

  return (
    <main data-wedom-home>
      <section className="border-b border-line bg-surface" style={{ backgroundImage: GRID_BG }}>
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:py-24 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-center lg:gap-16">
          <div className="min-w-0">
            <p className="wedom-rise mkt-label flex items-center gap-3">
              <span className="h-px w-6 shrink-0 bg-strong" aria-hidden />
              Учётная система для застройщиков Таджикистана
            </p>
            <h1 className="wedom-rise-2 mt-6 max-w-[20ch] text-ink">
              Весь дом на одних <em>цифрах</em>
            </h1>
            <p className="wedom-rise-3 mt-6 max-w-[46ch] text-[16.5px] leading-8 text-secondary">
              Шахматка продаж, договоры с графиками платежей, касса в долларах и сомони, склад и квартплата сданного
              дома. Одна база вместо таблиц Excel и кассовых тетрадей.
            </p>
            <div className="wedom-rise-4 mt-8 flex flex-wrap gap-2">
              <ActionLink href="/app/today">Открыть демо</ActionLink>
              <ActionLink href="/pricing" tone="secondary">
                Посчитать лицензию
              </ActionLink>
            </div>
            <div className="wedom-rise-5 mt-9 max-w-[54ch] border-t border-line pt-4">
              <p className="num flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] uppercase leading-5 tracking-[0.14em] text-secondary">
                {["Шахматка", "Договоры", "Касса", "Склад", "Квартплата", "Отчёты"].map((item, itemIndex) => (
                  <span key={item} className="flex items-center gap-3">
                    {itemIndex > 0 ? (
                      <span className="hidden text-strong sm:inline" aria-hidden>
                        ·
                      </span>
                    ) : null}
                    {item}
                  </span>
                ))}
              </p>
              <p className="mt-1.5 text-[12.5px] leading-6 text-muted">
                Ещё <span className="num">{MODULE_COUNT - 6}</span> разделов откроются в меню демо.
              </p>
              <p className="mt-1 text-[12.5px] leading-6 text-muted">
                Вход по почте сотрудника, пароль не нужен. Сломать демо нельзя: сохранять там нечего, расчёты настоящие.
              </p>
            </div>
          </div>
          <figure className="wedom-rise-4 min-w-0 lg:justify-self-end">
            <div className="mkt-label mb-3 flex items-center justify-between gap-4">
              <span>Фасад · блок А</span>
              <span className="num tracking-[0.12em]">
                {parkA?.floors ?? 9} эт · {parkA?.entrances ?? 2} подъезда
              </span>
            </div>
            <div className="relative">
              <ChessHero />
              <CornerTicks />
            </div>
          </figure>
        </div>
      </section>

      <section className="border-b border-line">
        <div className="mx-auto max-w-6xl px-5 py-10 md:py-12">
          <dl className="grid grid-cols-2 md:grid-cols-4">
            {(
              [
                ["Жилых комплексов", state.projects.length],
                ["Квартир в системе", state.units.length],
                ["Договоров", state.contracts.length],
                ["Операций в кассе", cashOps],
              ] as const
            ).map(([label, value], index) => (
              <div
                key={label}
                className={`min-w-0 py-6 md:py-7 ${index % 2 === 1 ? "border-l border-line pl-5" : ""} ${
                  index > 0 ? "md:border-l md:border-line md:pl-8" : "md:pr-8"
                } ${index > 1 ? "border-t md:border-t-0" : ""}`}
              >
                <dd className="num text-[44px] font-medium leading-[0.9] tracking-[-0.04em] text-ink md:text-[60px]">
                  <Counter value={value} />
                </dd>
                <dt className="mkt-label mt-4">{label}</dt>
              </div>
            ))}
          </dl>
          <p className="mt-9 border-t border-line pt-3 text-[12px] leading-6 text-muted">
            Цифры демо-стенда, а не маркетинг: считаются из тех же данных, которые откроются вам в программе.
          </p>
        </div>
      </section>

      <Section
        index="01"
        title={`${MODULE_COUNT} модулей, и все входят в цену`}
        intro="Отдельной платы за модуль нет и не будет: она означала бы, что вы платите за разговоры о том, какие модули вам считать. Администратор включает компании те разделы, которыми она пользуется, на счёт это не влияет."
        band
        reveal={false}
      >
        <ModuleExplorer />
      </Section>

      <Section
        index="02"
        title="Одно число: в договоре, в кассе и в отчёте"
        intro="Ползунки справа считают по той же формуле, что и договор в демо: поставьте цену и срок, график построится сам."
      >
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_520px] lg:items-start lg:gap-10">
          <div className="max-w-xl min-w-0">
            <p className="text-[15px] leading-7 text-secondary">
              План и факт по договору, отклонение от графика, остаток и просрочка считаются в одном расчёте. То же число
              печатается в договоре, его видит кассир при приёме денег и берёт отчёт за месяц.
            </p>
            <ul className="mt-5 rounded-md border border-line bg-surface" style={{ boxShadow: CARD_SHADOW }}>
              {[
                ["Договор", "Печатается с графиком платежей и остатком на дату печати."],
                ["Касса", "При приёме взноса кассир видит ближайший платёж и отклонение по договору."],
                ["Отчёт", "Должники собираются из тех же строк, без пересчёта руками."],
              ].map(([title, text], index) => (
                <li key={title} className={`flex gap-3.5 p-4 ${index > 0 ? "border-t border-line" : ""}`}>
                  <span className="num mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-tint-line bg-tint text-[12px] text-navy">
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
        index="03"
        title="Несколько ООО и жилых комплексов в одном окне"
        intro="Жилых комплексов столько, сколько нужно: комплекс не входит в счёт, потому что тариф считает квартиры, а не дома. Если фирм несколько, переключение между ними прямо в программе, тем же селектором в углу."
        band
      >
        <CompaniesSlice />
      </Section>

      <Section index="04" title="Документы из системы, а не из папки" split reveal={false}>
        <DocumentsGrid />
      </Section>

      <Section
        index="05"
        title="Каждый видит своё"
        intro="Права выдаются по роли и по жилому комплексу. Меню подстраивается под роль, лишние разделы не мешают и не подсказывают чужие цифры."
        band
      >
        <RolesSlice />
      </Section>

      <Section
        index="06"
        title="Не верьте на слово, откройте"
        intro="По адресам ниже работает та же программа, что и у застройщиков, только компания в ней вымышленная. Регистрации нет, заявку оставлять не нужно, сломать нельзя."
        reveal={false}
      >
        <DemoOpenCards />
      </Section>

      <Section
        index="07"
        title="Переезд с таблиц: наша работа, а не ваша"
        intro="Смену программы откладывают не из-за цены, а из-за накопленного: шахматка в Excel, договоры в папке, платежи в тетради. Переносить это вручную никто не станет, поэтому переносим мы."
        band
        split
        reveal={false}
      >
        <MigrationSteps />
        <div className="mt-3">
          <TextLink href="/pricing">Подробно про подключение и цену</TextLink>
        </div>
      </Section>

      <Section index="08" title="Один тариф на всех, без полос и порогов">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-start lg:gap-10">
          <div className="max-w-xl min-w-0">
            <div className="flex items-baseline gap-3">
              <span className="num text-[72px] font-medium leading-[0.85] tracking-[-0.045em] text-ink md:text-[96px]">
                <Counter value={license.pricePerUnit} />
              </span>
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
          <dl className="min-w-0 rounded-md border border-line bg-surface text-[14px]" style={{ boxShadow: CARD_SHADOW }}>
            {[
              ["Квартир в стройке в демо", String(license.activeUnits)],
              ["Минимальный счёт за год", formatMoney(license.minimum, "TJS")],
              ["Внедрение, один раз", formatMoney(5900, "TJS")],
              ["Сотрудники и модули", "включены, без доплаты"],
            ].map(([label, value], index) => (
              <div key={label} className={`flex items-center justify-between gap-4 px-5 py-4 ${index > 0 ? "border-t border-line" : ""}`}>
                <dt className="min-w-0 text-[13.5px] text-secondary">{label}</dt>
                <dd className="num shrink-0 font-medium text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Section>

      <Section title="Новости" index="09" intro="Что изменилось и где это посмотреть в демо." band reveal={false}>
        <HomeNews />
        <div className="mt-4">
          <TextLink href="/changelog">Все новости журнала</TextLink>
        </div>
      </Section>

      <Section title="Остались вопросы: позвоните или напишите" index="10" reveal={false}>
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
