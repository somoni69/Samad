import type { Metadata } from "next";
import { annualLicenseFee, formatMoney } from "@wedom/shared";
import { ActionLink, Card, CardGrid, CtaBand, IconTile, MarketingHero, Section, TextLink, CARD_SHADOW } from "@/features/marketing/frame";
import { LicenseCalculator } from "@/features/marketing/license-calculator";

export const metadata: Metadata = {
  title: "Тариф",
  description: "Калькулятор годовой лицензии WeEstate: 70 сомони за квартиру в стройке, минимум 9 900 сомони.",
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
        aside={
          <div className="border border-line bg-surface" style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}>
            <div className="border-b border-line p-5">
              <div className="text-[13px] text-secondary">Годовая лицензия</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="num text-[34px] font-medium leading-none tracking-[-0.02em] text-ink">{formatMoney(unitPrice, "TJS")}</span>
                <span className="text-[13px] text-secondary">за квартиру в стройке в год</span>
              </div>
            </div>
            <dl className="divide-y divide-line text-[13px]">
              <div className="flex items-center justify-between gap-4 px-5 py-3">
                <dt className="text-secondary">Минимум за год</dt>
                <dd className="num text-ink">{formatMoney(minimum, "TJS")}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-5 py-3">
                <dt className="text-secondary">Сданный блок</dt>
                <dd className="num text-ink">0 сомони</dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-5 py-3">
                <dt className="text-secondary">Внедрение, один раз</dt>
                <dd className="num text-ink">{formatMoney(ONBOARDING, "TJS")}</dd>
              </div>
            </dl>
          </div>
        }
      />
      <LicenseCalculator />
      <Section title="Правила тарифа" band>
        <CardGrid cols={3}>
          <Card>
            <IconTile name="building" />
            <h3 className="mt-4 text-[14px] font-medium text-ink">Квартира в стройке</h3>
            <p className="num mt-1 text-[14px] leading-6 text-secondary">{formatMoney(unitPrice, "TJS")} в год</p>
          </Card>
          <Card>
            <IconTile name="tag" />
            <h3 className="mt-4 text-[14px] font-medium text-ink">Минимум за год</h3>
            <p className="num mt-1 text-[14px] leading-6 text-secondary">{formatMoney(minimum, "TJS")}</p>
          </Card>
          <Card>
            <IconTile name="key" />
            <h3 className="mt-4 text-[14px] font-medium text-ink">Сданный блок</h3>
            <p className="mt-1 text-[14px] leading-6 text-secondary">0 сомони. Архив и квартплата остаются</p>
          </Card>
          <Card>
            <IconTile name="box" />
            <h3 className="mt-4 text-[14px] font-medium text-ink">Паркинг и кладовая</h3>
            <p className="mt-1 text-[14px] leading-6 text-secondary">В лицензию не входят</p>
          </Card>
          <Card>
            <IconTile name="users" />
            <h3 className="mt-4 text-[14px] font-medium text-ink">Сотрудники и модули</h3>
            <p className="mt-1 text-[14px] leading-6 text-secondary">Входят в ту же лицензию, без доплаты за место</p>
          </Card>
          <Card>
            <IconTile name="layers" />
            <h3 className="mt-4 text-[14px] font-medium text-ink">Внедрение</h3>
            <p className="mt-1 text-[14px] leading-6 text-secondary">
              <span className="num">{formatMoney(ONBOARDING, "TJS")}</span> один раз. В калькулятор не входит
            </p>
          </Card>
        </CardGrid>
        <p className="mt-5 text-[14px] leading-6 text-secondary">
          Ползунок передаёт в расчёт только квартиры в стройке. Поле «сданные квартиры» к оплате не прибавляется.
        </p>
        <div className="mt-2">
          <TextLink href="/pricing-details">Разбор на цифрах: 80 и 200 квартир, затем сдача корпуса</TextLink>
        </div>
      </Section>
      <CtaBand title="Проверьте расчёт на демо" text="Демо заполнено объектами: вход по почте сотрудника, пароль показан на странице входа.">
        <ActionLink href="/app/today" tone="inverse">
          Открыть демо
        </ActionLink>
        <ActionLink href="#calc" tone="outline-inverse">
          Посчитать лицензию
        </ActionLink>
      </CtaBand>
    </main>
  );
}