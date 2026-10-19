import type { Metadata } from "next";
import { ActionLink, CtaBand, MarketingHero, Section } from "@/features/marketing/frame";
import { HousingSlice } from "@/features/marketing/demo-slices";

export const metadata: Metadata = {
  title: "Управляющая компания",
  description: "Квартплата сданного дома: начисление за м², оплаты, квитанции и заявки жильцов.",
};

export default function PropertyManagementPage() {
  return (
    <main>
      <MarketingHero
        title="Учёт для управляющей компании"
        lead="Сданный дом выходит из лицензии застройщика и остаётся в квартплате. Начисление идёт за квадратный метр, оплата закрывает строку, заявка жильца живёт отдельным списком."
        actions={
          <>
            <ActionLink href="/app/housing">Открыть квартплату</ActionLink>
            <ActionLink href="/pricing" tone="secondary">
              Почему сданный дом стоит 0
            </ActionLink>
          </>
        }
      />
      <Section
        title="Начисление, квитанция, заявка"
        intro="Тариф умножается на площадь квартиры. Оплата садится в ту же строку. Из неё печатается квитанция. Заявка на стояк или подъезд не смешивается с долгом по взносу дольщика."
      >
        <HousingSlice />
      </Section>
      <CtaBand title="Откройте квартплату в демо" text="Сданный дом уже в демо: начисления, оплаты, квитанции и заявки жильцов.">
        <ActionLink href="/app/housing" tone="inverse">
          Открыть квартплату
        </ActionLink>
        <ActionLink href="/pricing" tone="outline-inverse">
          Почему сданный дом стоит 0
        </ActionLink>
      </CtaBand>
    </main>
  );
}
