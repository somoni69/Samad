import type { Metadata } from "next";
import { NAV_GROUPS } from "@wedom/shared";
import { ActionLink, Card, CardGrid, CtaBand, IconTile, MODULE_COUNT, MarketingHero, Section, StatStrip, TextLink, type IconName } from "@/features/marketing/frame";
import { DeveloperBlocks, ReadinessPanel } from "@/features/marketing/demo-slices";

export const metadata: Metadata = {
  title: "Программа для застройщика",
  description: "Сценарий WeEstate: жилой комплекс, шахматка, график стройки, себестоимость и движение денег.",
};

const ICON_OF: Record<string, IconName> = { "01": "building", "02": "grid", "03": "bars", "04": "chart" };

const STEPS = [
  {
    n: "01",
    title: "Жилой комплекс",
    text: "Создаёте ЖК, блок, подъезд и этаж. Помещения приходят списком: номер, площадь, цена за м², валюта USD или TJS. В демо уже стоят ЖК Демо-Парк, ЖК Образец и сданный ЖК Пример.",
    href: "/app/projects",
    link: "Открыть проекты",
  },
  {
    n: "02",
    title: "Шахматка",
    text: "Свободная ячейка открывает бронь или договор. Рамка показывает статус: в продаже, в оформлении, в рассрочке, продано.",
    href: "/app/chess",
    link: "Открыть шахматку",
  },
  {
    n: "03",
    title: "График стройки",
    text: "По блоку видны готовность, текущий этап, плановая сдача и сдвиг в днях. Ход стройки можно открыть покупателю в кабинете.",
    href: "/app/schedule",
    link: "Открыть график",
  },
  {
    n: "04",
    title: "Себестоимость и ДДС",
    text: "Расходы садятся на объект. Отчёт собирает план и факт стройки, движение денег и прогноз взносов. Валюта переключается между USD и TJS.",
    href: "/app/reports",
    link: "Открыть отчёты",
  },
] as const;

export default function DeveloperPage() {
  return (
    <main>
      <MarketingHero
        title="Программа для застройщика"
        lead="От карточки жилого комплекса до себестоимости стройки и движения денег. Демо заполнено объектами, вход по почте сотрудника."
        actions={
          <>
            <ActionLink href="/app/projects">Открыть проекты</ActionLink>
            <ActionLink href="/app/reports" tone="secondary">
              Сводка и ДДС
            </ActionLink>
          </>
        }
        aside={<ReadinessPanel />}
      />
      <section>
        <div className="mx-auto max-w-6xl px-5 pt-8 md:pt-10">
          <StatStrip
            items={[
              { label: "Модулей в программе", value: String(MODULE_COUNT) },
              { label: "Контуров учёта", value: String(NAV_GROUPS.length) },
              { label: "Валюты кассы", value: "USD · TJS" },
              { label: "Ролей доступа", value: "8" },
            ]}
          />
        </div>
      </section>
      <Section title="Сквозной сценарий" intro="Четыре экрана в том порядке, в котором дом проходит компанию.">
        <CardGrid cols={2}>
          {STEPS.map((step) => (
            <Card key={step.n}>
              <div className="flex items-center justify-between">
                <IconTile name={ICON_OF[step.n] ?? "layers"} />
                <span className="num text-[12px] text-muted">{step.n}</span>
              </div>
              <h3 className="mt-4 text-[16px] font-semibold tracking-[-0.01em] text-ink">{step.title}</h3>
              <p className="mt-2 text-[14px] leading-6 text-secondary">{step.text}</p>
              <div className="mt-3">
                <TextLink href={step.href}>{step.link}</TextLink>
              </div>
            </Card>
          ))}
        </CardGrid>
      </Section>
      <Section
        title="Объекты демо-стенда"
        intro="Сданный корпус остаётся в архиве и в квартплате. В лицензию стройки он уже не входит."
        band
      >
        <DeveloperBlocks />
      </Section>
      <CtaBand title="Откройте демо" text="Демо открывается по почте сотрудника: пароль показан на странице входа.">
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