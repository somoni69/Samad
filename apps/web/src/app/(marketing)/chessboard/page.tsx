import type { Metadata } from "next";
import { ActionLink, Card, CardGrid, CtaBand, IconTile, MarketingHero, Section, type IconName } from "@/features/marketing/frame";
import { ChessSlice, ChessStats } from "@/features/marketing/sample-slices";

export const metadata: Metadata = {
  title: "Шахматка продаж",
  description: "Три режима шахматки Samad: сетка, интерактивный фасад и презентация во весь экран.",
};

const MODE_ICON: IconName[] = ["grid", "layers", "building"];

const MODES = [
  {
    name: "Сетка",
    screen: "Этажи снизу вверх. В ячейке номер, комнатность, площадь и цена. Фильтр по ЖК, блоку, комнатности и статусу.",
    who: "Менеджер",
  },
  {
    name: "Интерактивный фасад",
    screen: "Рендер дома. Наведение на этаж подсвечивает секцию и показывает, сколько квартир свободно.",
    who: "Показ покупателю",
  },
  {
    name: "Презентация во весь экран",
    screen: "Меню и внутренние суммы скрыты. На экране остаётся фонд для зала продаж.",
    who: "Телевизор в офисе",
  },
] as const;

export default function ChessboardPage() {
  return (
    <main>
      <MarketingHero
        title="Шахматка продаж"
        lead="Три режима одного фонда: сетка для менеджера, фасад для показа и полный экран для телевизора в офисе продаж."
        actions={
          <>
            <ActionLink href="/crm/contact">Оставить заявку</ActionLink>
            <ActionLink href="/developer" tone="secondary">
              Сценарий застройщика
            </ActionLink>
          </>
        }
        aside={<ChessStats />}
      />
      <Section title="Три режима">
        <CardGrid cols={3}>
          {MODES.map((mode, index) => (
            <Card key={mode.name}>
              <IconTile name={MODE_ICON[index] ?? "grid"} />
              <h3 className="mt-4 text-[16px] font-semibold tracking-[-0.01em] text-ink">{mode.name}</h3>
              <p className="mt-2 text-[14px] leading-6 text-secondary">{mode.screen}</p>
              <div className="mt-4 border-t border-line pt-3 text-[13px] text-secondary">
                Где включают: <span className="text-ink">{mode.who}</span>
              </div>
            </Card>
          ))}
        </CardGrid>
      </Section>
      <Section title="Пример: ЖК Сомон-Парк, блок А" intro="Цифры учебные. Полный фасад и полный экран открываются в шахматке." band>
        <ChessSlice />
      </Section>
      <CtaBand title="Подключите свою компанию" text="Оставьте заявку: менеджер покажет Samad на ваших объектах и откроет доступ.">
        <ActionLink href="/crm/contact" tone="inverse">Оставить заявку</ActionLink>
        <ActionLink href="/pricing" tone="outline-inverse">
          Посмотреть тариф
        </ActionLink>
      </CtaBand>
    </main>
  );
}