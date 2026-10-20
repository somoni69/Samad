import type { Metadata } from "next";
import { buildEqualSchedule, formatDate, formatMoney, sum2 } from "@wedom/shared";
import { ActionLink, CtaBand, MarketingHero, Section, Sheet } from "@/features/marketing/frame";
import { InstallmentLive } from "@/features/marketing/demo-slices";

export const metadata: Metadata = {
  title: "Учёт рассрочки",
  description: "Графики платежей, отклонение от плана, договоры в USD и TJS, напоминания SMS и WhatsApp.",
};

const PRINCIPAL = 12000;
const COUNT = 6;
const FIRST_DUE = "2026-11-15";

export default function InstallmentsPage() {
  const rows = buildEqualSchedule(PRINCIPAL, COUNT, FIRST_DUE);
  const total = sum2(rows.map((row) => row.plannedAmount));

  return (
    <main>
      <MarketingHero
        title="Учёт рассрочки"
        lead="График строится от остатка после первоначального взноса. Отклонение видно по договору. Напоминание уходит в SMS или WhatsApp. Договор живёт в долларах или в сомони."
        actions={
          <>
            <ActionLink href="/app/contracts">Открыть договоры</ActionLink>
            <ActionLink href="/buyer-portal" tone="secondary">
              Кабинет покупателя
            </ActionLink>
          </>
        }
      />
      <Section
        title="Равные доли"
        intro="Учебный график на остаток договора, не строка из базы. Последний платёж забирает хвост округления, чтобы сумма долей сошлась с остатком."
      >
        <Sheet>
          <table className="w-full text-left text-[13px]">
            <thead className="whitespace-nowrap border-b border-strong text-[12px] font-medium text-muted">
              <tr>
                {["№", "Дата", "Сумма"].map((cell) => (
                  <th key={cell} className="h-9 px-2 font-medium">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.installmentNumber} className="border-t border-line">
                  <td className="num h-9 px-2">{row.installmentNumber}</td>
                  <td className="num px-2">{formatDate(row.dueDate)}</td>
                  <td className="num px-2">{formatMoney(row.plannedAmount, "USD")}</td>
                </tr>
              ))}
              <tr className="border-t border-line bg-subtle">
                <td className="h-9 px-2 font-medium">Итого</td>
                <td className="px-2" />
                <td className="num px-2 font-medium">{formatMoney(total, "USD")}</td>
              </tr>
            </tbody>
          </table>
        </Sheet>
        <p className="mt-3 text-[13px] text-secondary">
          Остаток примера <span className="num">{formatMoney(PRINCIPAL, "USD")}</span> на {COUNT} платежей с{" "}
          <span className="num">{formatDate(FIRST_DUE)}</span>. Сумма строк{" "}
          <span className="num">{formatMoney(total, "USD")}</span>.
        </p>
      </Section>
      <InstallmentLive />
      <CtaBand title="Откройте договоры в демо" text="Графики, отклонения и печать договора: расчёты настоящие, вход по почте сотрудника.">
        <ActionLink href="/app/contracts" tone="inverse">
          Открыть договоры
        </ActionLink>
        <ActionLink href="/pricing" tone="outline-inverse">
          Посмотреть тариф
        </ActionLink>
      </CtaBand>
    </main>
  );
}
