import type { Metadata } from "next";
import { annualLicenseFee, formatMoney } from "@wedom/shared";
import { ActionLink, MarketingHero, Section, Sheet, TextLink } from "@/features/marketing/frame";
import { LicenseCalculator } from "@/features/marketing/license-calculator";

export const metadata: Metadata = {
  title: "Тариф",
  description: "Калькулятор годовой лицензии WeDom: 70 сомони за квартиру в стройке, минимум 9 900 сомони.",
};

const ONBOARDING = 5900;

export default function PricingPage() {
  const unitPrice = annualLicenseFee(1, 70, 0);
  const minimum = annualLicenseFee(0, 70, 9900);

  return (
    <main>
      <MarketingHero
        title="Тариф и калькулятор"
        lead="Годовая лицензия считается по квартирам в строящемся блоке. Сданный дом в эту сумму не входит. Сотрудники и модули отдельно не тарифицируются."
        actions={
          <>
            <ActionLink href="#calc">Посчитать лицензию</ActionLink>
            <ActionLink href="/app/today" tone="secondary">
              Открыть демо
            </ActionLink>
          </>
        }
      />
      <LicenseCalculator />
      <Section title="Правила тарифа" band>
        <Sheet>
          <table className="w-full text-left text-[13px]">
            <thead className="bg-subtle text-[12px] font-medium text-secondary">
              <tr>
                <th className="h-9 px-2 font-medium">Правило</th>
                <th className="h-9 px-2 font-medium">Как считается</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-line">
                <td className="h-9 px-2">Квартира в стройке</td>
                <td className="num px-2">{formatMoney(unitPrice, "TJS")} в год</td>
              </tr>
              <tr className="border-t border-line">
                <td className="h-9 px-2">Минимум за год</td>
                <td className="num px-2">{formatMoney(minimum, "TJS")}</td>
              </tr>
              <tr className="border-t border-line">
                <td className="h-9 px-2">Сданный блок</td>
                <td className="px-2">0 сомони. Архив и квартплата остаются</td>
              </tr>
              <tr className="border-t border-line">
                <td className="h-9 px-2">Паркинг и кладовая</td>
                <td className="px-2">В лицензию не входят</td>
              </tr>
              <tr className="border-t border-line">
                <td className="h-9 px-2">Сотрудники и модули</td>
                <td className="px-2">Входят в ту же лицензию, без доплаты за место</td>
              </tr>
              <tr className="border-t border-line">
                <td className="h-9 px-2">Внедрение</td>
                <td className="px-2">
                  <span className="num">{formatMoney(ONBOARDING, "TJS")}</span> один раз. В калькулятор не входит
                </td>
              </tr>
            </tbody>
          </table>
        </Sheet>
        <p className="mt-4 text-[14px] leading-6 text-secondary">
          Ползунок передаёт в расчёт только квартиры в стройке. Поле «сданные квартиры» к оплате не прибавляется.
        </p>
        <div className="mt-3">
          <TextLink href="/pricing-details">Разбор на цифрах: 80 и 200 квартир, затем сдача корпуса</TextLink>
        </div>
      </Section>
    </main>
  );
}
