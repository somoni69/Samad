import type { Metadata } from "next";
import { ActionLink, CtaBand, MarketingHero, Section } from "@/features/marketing/frame";
import { BuyerSlice } from "@/features/marketing/demo-slices";
import { PortalQr } from "@/features/marketing/portal-qr";

export const metadata: Metadata = {
  title: "Кабинет покупателя",
  description: "Кабинет покупателя WeEstate: вход по телефону и QR, платежи, остаток долга и ход стройки.",
};

export default function BuyerPortalPage() {
  return (
    <main>
      <MarketingHero
        title="Кабинет покупателя"
        lead="Покупатель открывает кабинет по телефону из договора или по QR с ресепшена. Внутри взносы, остаток долга и ход стройки своего блока."
        actions={
          <>
            <ActionLink href="/lk">Открыть кабинет</ActionLink>
            <ActionLink href="/app/client-portal" tone="secondary">
              Ссылка и QR для офиса
            </ActionLink>
          </>
        }
      />
      <Section title="Вход по телефону и QR">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_160px]">
          <div className="max-w-2xl space-y-3 text-[14px] leading-6 text-secondary">
            <p>Адрес кабинета /lk. Покупатель вводит телефон, который стоит в договоре. Отдельный пароль для входа не задаётся.</p>
            <p>На ресепшене печатают QR на этот адрес. В офисе продаж видно, у каких номеров открыт кабинет и где номер задвоился.</p>
            <p>Если по блоку включён показ хода стройки, покупатель видит готовность и текущий этап. Чужие договоры в кабинет не попадают.</p>
          </div>
          <PortalQr />
        </div>
      </Section>
      <Section title="Карточка из демо" band>
        <BuyerSlice />
      </Section>
      <CtaBand title="Печатайте QR и открывайте кабинет" text="Кабинет покупателя работает в демо: телефон из договора, пароль не нужен.">
        <ActionLink href="/lk" tone="inverse">
          Открыть кабинет
        </ActionLink>
        <ActionLink href="/app/client-portal" tone="outline-inverse">
          Ссылка и QR для офиса
        </ActionLink>
      </CtaBand>
    </main>
  );
}
