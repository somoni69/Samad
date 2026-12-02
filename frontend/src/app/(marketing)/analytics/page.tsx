import type { Metadata } from "next";
import { ActionLink, CtaBand, MarketingHero, Section } from "@/features/marketing/frame";
import { AnalyticsKpis, CashflowChart, ForecastStrip, ProjectsBoard } from "@/features/marketing/analytics-slices";

export const metadata: Metadata = {
  title: "Аналитика и отчёты",
  description: "Продажи, деньги и долги по каждому объекту застройщика: отчёты Samad без выгрузок в Excel.",
};

/** Отчёты CRM «Аналитика и отчёты»: что видит директор, и по какому отчёту. */
const REPORTS = [
  ["Сводка по объектам", "Фонд, продано, свободно, сумма договоров, оплата и долг по каждому блоку."],
  ["Финансы ДДС", "Приход, расход и сальдо по месяцам в долларах или сомони."],
  ["Остатки по счетам", "Касса и банк на начало и конец периода, обороты за период."],
  ["Обороты по статьям", "Куда ушли деньги: материалы, зарплата, подрядчики, налоги."],
  ["Взаиморасчёты", "Долги покупателей и долги компании поставщикам в одной таблице."],
  ["Склад и активы", "Остатки материалов в деньгах и имущество компании."],
  ["Бюджет стройки", "План и факт расходов по каждому блоку."],
  ["Прогноз денег", "Сколько взносов придёт по графикам договоров в ближайшие месяцы."],
] as const;

export default function AnalyticsPage() {
  return (
    <main>
      <MarketingHero
        title="Аналитика и отчёты"
        lead="Директор видит продажи, деньги и долги по каждому объекту. Цифры собираются из договоров, кассы и склада — без выгрузок в Excel."
        actions={
          <>
            <ActionLink href="/crm/contact">Оставить заявку</ActionLink>
            <ActionLink href="/crm/login" tone="secondary">
              Войти в CRM
            </ActionLink>
          </>
        }
        aside={<AnalyticsKpis />}
      />
      <Section title="Деньги и объекты" intro="Цифры учебные. В CRM каждую сводку можно отфильтровать по периоду, распечатать и скачать в CSV.">
        <div className="mkt-an-grid">
          <CashflowChart />
          <ForecastStrip />
          <div className="mkt-an-wide">
            <ProjectsBoard />
          </div>
        </div>
      </Section>
      <Section title="Восемь отчётов" intro="Все в разделе «Аналитика и отчёты», в долларах или сомони.">
        <ul className="mkt-pkg-list">
          {REPORTS.map(([title, text]) => (
            <li key={title}>
              <div className="mkt-an-report">
                <span className="mkt-pkg-list-title">{title}</span>
                <span className="mkt-pkg-list-text">{text}</span>
              </div>
            </li>
          ))}
        </ul>
      </Section>
      <CtaBand title="Покажем отчёты на ваших цифрах" text="Оставьте заявку: менеджер заведёт ваш объект и покажет сводки на нём.">
        <ActionLink href="/crm/contact" tone="inverse">
          Оставить заявку
        </ActionLink>
      </CtaBand>
    </main>
  );
}
