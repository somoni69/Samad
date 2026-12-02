import type { Metadata } from "next";
import { ActionLink, CtaBand, MarketingHero, Section } from "@/features/marketing/frame";
import { HousingSlice } from "@/features/marketing/sample-slices";

export const metadata: Metadata = {
  title: "Управляющая компания",
  description: "Квартплата сданного дома: начисление за м², оплаты, квитанции и заявки жильцов.",
};

export default function PropertyManagementPage() {
  return (
    <main>
      <MarketingHero
        title="Учёт для управляющей компании"
        lead="Сданный дом остаётся в той же базе и переходит в квартплату. Начисление идёт за квадратный метр, оплата закрывает строку, заявка жильца живёт отдельным списком."
        actions={
          <>
            <ActionLink href="/crm/contact">Оставить заявку</ActionLink>
          </>
        }
      />
      <Section
        title="Начисление, квитанция, заявка"
        intro="Тариф умножается на площадь квартиры. Оплата садится в ту же строку. Из неё печатается квитанция. Заявка на стояк или подъезд не смешивается с долгом по взносу дольщика."
      >
        <HousingSlice />
      </Section>
      <CtaBand title="Подключите свою компанию" text="Оставьте заявку: менеджер покажет Samad на ваших объектах и откроет доступ.">
        <ActionLink href="/crm/contact" tone="inverse">Оставить заявку</ActionLink>
      </CtaBand>
    </main>
  );
}
