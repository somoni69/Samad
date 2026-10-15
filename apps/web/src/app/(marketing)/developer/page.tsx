import type { Metadata } from "next";
import { ActionLink, MarketingHero, Section, SplitItem, SplitList, TextLink } from "@/features/marketing/frame";
import { DeveloperBlocks } from "@/features/marketing/demo-slices";

export const metadata: Metadata = {
  title: "Программа для застройщика",
  description: "Сценарий WeDom: жилой комплекс, шахматка, график стройки, себестоимость и движение денег.",
};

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
        lead="От карточки жилого комплекса до себестоимости стройки и движения денег. Демо заполнено объектами и открывается без пароля."
        actions={
          <>
            <ActionLink href="/app/projects">Открыть проекты</ActionLink>
            <ActionLink href="/app/reports" tone="secondary">
              Сводка и ДДС
            </ActionLink>
          </>
        }
      />
      <Section title="Сквозной сценарий" intro="Четыре экрана в том порядке, в котором дом проходит компанию.">
        <SplitList>
          {STEPS.map((step) => (
            <SplitItem key={step.n}>
              <div className="num text-[12px] text-muted">{step.n}</div>
              <h3 className="mt-1 text-[14px] font-medium text-ink">{step.title}</h3>
              <p className="mt-2 text-[14px] leading-6 text-secondary">{step.text}</p>
              <div className="mt-3">
                <TextLink href={step.href}>{step.link}</TextLink>
              </div>
            </SplitItem>
          ))}
        </SplitList>
      </Section>
      <Section
        title="Объекты демо-стенда"
        intro="Сданный корпус остаётся в архиве и в квартплате. В лицензию стройки он уже не входит."
        band
      >
        <DeveloperBlocks />
      </Section>
    </main>
  );
}
