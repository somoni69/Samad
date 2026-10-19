import type { Metadata } from "next";
import { ActionLink, CtaBand, MarketingHero, Section } from "@/features/marketing/frame";
import { RegionSlice } from "@/features/marketing/demo-slices";

export const metadata: Metadata = {
  title: "Застройщику в Таджикистане",
  description: "Бивалютный учёт сомони и доллара, русский интерфейс и SMS для застройщика в Таджикистане.",
};

export default function RegionPage() {
  return (
    <main>
      <MarketingHero
        title="Застройщику в Таджикистане"
        lead="Касса ведёт сомони и доллары отдельными счетами. Интерфейс на русском. Напоминание о взносе уходит через SMS или WhatsApp. Текст договора на этой странице не публикуется."
        actions={
          <>
            <ActionLink href="/app/exchangerates">Открыть курс</ActionLink>
            <ActionLink href="/installments" tone="secondary">
              Рассрочка в двух валютах
            </ActionLink>
          </>
        }
      />
      <Section title="Сомони и доллар">
        <div className="max-w-2xl space-y-3 text-[14px] leading-6 text-secondary">
          <p>Договор хранит свою валюту и курс на дату подписи. Поздняя запись в журнале курса не переписывает старые проводки и старые графики.</p>
          <p>Обмен в кассе пишет две строки: доллары и сомони по курсу сделки. Перевод между кассой, сейфом и расчётным счётом не смешивает валюты.</p>
          <p>Интерфейс сотрудников на русском. Печатную форму договора на русском или таджикском загружает застройщик. Образец юридического договора здесь не приводится.</p>
        </div>
        <div className="mt-4">
          <RegionSlice />
        </div>
      </Section>
      <CtaBand title="Проверьте курс и кассу в демо" text="Обмен, перевод и журнал курсов: всё считается по настоящим правилам.">
        <ActionLink href="/app/cashbox" tone="inverse">
          Открыть кассу
        </ActionLink>
        <ActionLink href="/pricing" tone="outline-inverse">
          Посмотреть тариф
        </ActionLink>
      </CtaBand>
    </main>
  );
}
