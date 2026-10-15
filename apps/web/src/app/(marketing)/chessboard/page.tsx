import type { Metadata } from "next";
import { ActionLink, MarketingHero, Section, Sheet } from "@/features/marketing/frame";
import { ChessSlice } from "@/features/marketing/demo-slices";

export const metadata: Metadata = {
  title: "Шахматка продаж",
  description: "Три режима шахматки WeDom: сетка, интерактивный фасад и презентация во весь экран.",
};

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
            <ActionLink href="/app/chess">Открыть шахматку</ActionLink>
            <ActionLink href="/developer" tone="secondary">
              Сценарий застройщика
            </ActionLink>
          </>
        }
      />
      <Section title="Три режима">
        <Sheet>
          <table className="w-full text-left text-[13px]">
            <thead className="bg-subtle text-[12px] font-medium text-secondary">
              <tr>
                {["Режим", "Что на экране", "Где включают"].map((cell) => (
                  <th key={cell} className="h-9 px-2 font-medium">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MODES.map((mode) => (
                <tr key={mode.name} className="border-t border-line">
                  <td className="h-9 px-2 font-medium text-ink">{mode.name}</td>
                  <td className="max-w-xl px-2 py-2 leading-5 text-secondary">{mode.screen}</td>
                  <td className="px-2 text-secondary">{mode.who}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Sheet>
      </Section>
      <Section title="ЖК Демо-Парк, блок А" intro="Цифры взяты из демо-стенда. Полный фасад и полный экран открываются в шахматке." band>
        <ChessSlice />
      </Section>
    </main>
  );
}
