import type { Metadata } from "next";
import { annualLicenseFee, formatMoney } from "@wedom/shared";

function somoniWords(value: number) {
  return formatMoney(value, "TJS").replace(/ с\.$/, " сомони");
}
import { ActionLink, CtaBand, MarketingHero, Section, Sheet } from "@/features/marketing/frame";

export const metadata: Metadata = {
  title: "Разбор тарифа",
  description: "Примеры лицензии Samad: 80 и 200 квартир, затем снижение платежа после сдачи корпуса.",
};

function figures(activeUnits: number) {
  return {
    activeUnits,
    calculated: annualLicenseFee(activeUnits, 70, 0),
    due: annualLicenseFee(activeUnits, 70, 9900),
  };
}

function firstUnitsAtMinimum() {
  const minimum = annualLicenseFee(0, 70, 9900);
  for (let units = 0; units <= 400; units += 1) {
    if (annualLicenseFee(units, 70, 0) >= minimum) return units;
  }
  return 400;
}

export default function PricingDetailsPage() {
  const minimum = annualLicenseFee(0, 70, 9900);
  const small = figures(80);
  const large = figures(200);
  const start = figures(200);
  const after = figures(80);
  const mistaken = figures(80 + 120);
  const floor = firstUnitsAtMinimum();
  const examples = [small, large];

  return (
    <main>
      <MarketingHero
        title="Разбор тарифа"
        lead="Два опорных примера и сдача корпуса по этапам. Суммы считает тот же расчёт, что и калькулятор на странице тарифа."
        actions={
          <>
            <ActionLink href="/pricing#calc">Открыть калькулятор</ActionLink>
            <ActionLink href="/app/today" tone="secondary">
              Открыть демо
            </ActionLink>
          </>
        }
      />
      <Section title="Два примера">
        <Sheet>
          <table className="w-full text-left text-[13px]">
            <thead className="whitespace-nowrap border-b border-strong text-[12px] font-medium text-muted">
              <tr>
                {["Квартир в стройке", "Расчёт", "Минимум", "К оплате"].map((cell) => (
                  <th key={cell} className="h-9 px-2 font-medium">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {examples.map((row) => (
                <tr key={row.activeUnits} className="border-t border-line">
                  <td className="num h-9 px-2">{row.activeUnits}</td>
                  <td className="num px-2">{formatMoney(row.calculated, "TJS")}</td>
                  <td className="num px-2">{formatMoney(minimum, "TJS")}</td>
                  <td className="num px-2">{formatMoney(row.due, "TJS")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Sheet>
        <p className="mt-4 max-w-2xl text-[14px] leading-6 text-secondary">
          На <span className="num">{small.activeUnits}</span> квартирах расчёт{" "}
          <span className="num">{somoniWords(small.calculated)}</span>, к оплате{" "}
          <span className="num">{somoniWords(small.due)}</span>. На <span className="num">{large.activeUnits}</span>{" "}
          квартирах расчёт и к оплате совпадают: <span className="num">{somoniWords(large.due)}</span>. Минимум
          перестаёт поднимать платёж с <span className="num">{floor}</span> квартир.
        </p>
      </Section>
      <Section
        title="Сдача корпуса"
        intro="Тот же застройщик через год. Сданные квартиры из лицензии выходят, архив и квартплата остаются."
        band
      >
        <div className="max-w-2xl space-y-3 text-[14px] leading-6 text-secondary">
          <p>
            Старт. В стройке <span className="num">{start.activeUnits}</span> квартир, сданных нет. Расчёт{" "}
            <span className="num">{somoniWords(start.calculated)}</span>, к оплате{" "}
            <span className="num">{somoniWords(start.due)}</span>.
          </p>
          <p>
            Корпус на <span className="num">120</span> квартир получает статус «Сдан». В стройке остаются{" "}
            <span className="num">{after.activeUnits}</span>. Эти 120 в расчёт не передаются. Расчёт падает до{" "}
            <span className="num">{somoniWords(after.calculated)}</span>. Это ниже минимума{" "}
            <span className="num">{somoniWords(minimum)}</span>, поэтому к оплате{" "}
            <span className="num">{somoniWords(after.due)}</span>.
          </p>
          <p>
            Платёж снижается с <span className="num">{somoniWords(start.due)}</span> до{" "}
            <span className="num">{somoniWords(after.due)}</span>. Если прибавить сданные к строящимся, вышло бы{" "}
            <span className="num">{somoniWords(mistaken.due)}</span>. К оплате эта сумма не принимается.
          </p>
        </div>
        <div className="mt-4">
          <Sheet>
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead className="whitespace-nowrap border-b border-strong text-[12px] font-medium text-muted">
                <tr>
                  {["Этап", "В стройке", "Сдано", "Расчёт", "К оплате"].map((cell) => (
                    <th key={cell} className="h-9 px-2 font-medium">
                      {cell}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-line">
                  <td className="h-9 px-2">Оба корпуса в стройке</td>
                  <td className="num px-2">{start.activeUnits}</td>
                  <td className="num px-2">0</td>
                  <td className="num px-2">{formatMoney(start.calculated, "TJS")}</td>
                  <td className="num px-2">{formatMoney(start.due, "TJS")}</td>
                </tr>
                <tr className="border-t border-line">
                  <td className="h-9 px-2">Корпус сдан, остаток мал</td>
                  <td className="num px-2">{after.activeUnits}</td>
                  <td className="num px-2">120</td>
                  <td className="num px-2">{formatMoney(after.calculated, "TJS")}</td>
                  <td className="num px-2">{formatMoney(after.due, "TJS")}</td>
                </tr>
              </tbody>
            </table>
          </Sheet>
        </div>
      </Section>
      <CtaBand title="Посчитайте свою цену" text="Калькулятор считает по квартирам в стройке, сданные дома к оплате не прибавляются.">
        <ActionLink href="/pricing#calc" tone="inverse">
          Открыть калькулятор
        </ActionLink>
        <ActionLink href="/app/today" tone="outline-inverse">
          Открыть демо
        </ActionLink>
      </CtaBand>
    </main>
  );
}
