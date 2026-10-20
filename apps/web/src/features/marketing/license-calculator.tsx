"use client";

import { useState, type CSSProperties } from "react";
import { annualLicenseFee, formatMoney } from "@wedom/shared";
import { NumberField } from "@wedom/ui";
import { rangeFill } from "@/features/marketing/frame";

function somoni(value: number) {
  return formatMoney(value, "TJS");
}

function somoniWords(value: number) {
  return formatMoney(value, "TJS").replace(/ с\.$/, " сомони");
}

function clamp(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function LicenseCalculator() {
  const [activeText, setActiveText] = useState("80");
  const [commissionedText, setCommissionedText] = useState("120");

  const active = clamp(Number(activeText), 20, 400);
  const commissioned = clamp(Number(commissionedText), 0, 5000);
  const unitPrice = annualLicenseFee(1, 70, 0);
  const calculated = annualLicenseFee(active, 70, 0);
  const minimum = annualLicenseFee(0, 70, 9900);
  const due = annualLicenseFee(active, 70, 9900);
  const mixed = annualLicenseFee(active + commissioned, 70, 9900);
  const activeDrift = activeText.trim() !== "" && Number(activeText) !== active;

  return (
    <section id="calc" className="mkt-section scroll-mt-20">
      <div className="mkt-wrap">
        <div>
          <h2 className="max-w-[20ch]">Расчёт на год</h2>
          <p className="mkt-lede mt-5 max-w-[60ch]">
            Ползунок и поле задают квартиры в стройке. К оплате идёт большая из двух сумм: расчёт и минимум. Сданные квартиры в эту сумму не входят.
          </p>
        </div>
        <div className="mt-10">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-stretch lg:gap-12">
            <div className="border-t border-strong pt-6">
              <div className="flex items-end justify-between gap-4">
                <label className="block text-[13px] font-medium text-ink" htmlFor="active-units">
                  Квартиры в стройке
                </label>
                <span className="num text-[34px] font-medium leading-none text-ink">{active}</span>
              </div>
              <input
                id="active-units"
                type="range"
                min={20}
                max={400}
                step={1}
                value={active}
                onChange={(event) => setActiveText(event.target.value)}
                className="wedom-range mt-3 w-full"
                style={{ "--range-fill": rangeFill(20, 400, active) } as CSSProperties}
              />
              <div className="flex justify-between text-[12px] text-muted">
                <span className="num">20</span>
                <span className="num">400</span>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2 [&_input]:h-11 md:[&_input]:h-8">
                <NumberField
                  label="Квартиры в стройке"
                  type="number"
                  min={20}
                  max={400}
                  step={1}
                  value={activeText}
                  onChange={(event) => setActiveText(event.target.value)}
                  onBlur={() => setActiveText(String(active))}
                />
                <NumberField
                  label="Сданные квартиры"
                  type="number"
                  min={0}
                  max={5000}
                  step={1}
                  value={commissionedText}
                  onChange={(event) => setCommissionedText(event.target.value)}
                  onBlur={() => setCommissionedText(String(commissioned))}
                />
              </div>
              {activeDrift ? (
                <p className="mt-3 text-[12px] text-secondary">
                  В расчёт идёт <span className="num">{active}</span>. Диапазон ползунка от 20 до 400.
                </p>
              ) : null}
            </div>
            <div className="bg-surface p-4 sm:p-6">
              <div className="text-[14px] text-secondary">К оплате</div>
              <div className="num mt-1 text-[32px] font-medium leading-tight text-accent md:text-[38px]" aria-live="polite">
                {somoni(due)}
              </div>
              <table className="mt-5 w-full text-left text-[13px]">
                <tbody>
                  <Row label="Квартир в стройке" value={String(active)} />
                  <Row label="Сданные квартиры" value={`${commissioned} · 0 с.`} />
                  <Row label="Цена за квартиру в год" value={somoni(unitPrice)} />
                  <Row label="Расчёт" value={somoni(calculated)} />
                  <Row label="Минимум" value={somoni(minimum)} />
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div className="mt-8">
          <p className="max-w-[70ch] text-[15px] leading-7 text-secondary">
            К оплате <span className="num">{somoniWords(due)}</span> за <span className="num">{active}</span> квартир в стройке.
            {calculated < minimum ? " Расчёт ниже минимума, поэтому сработал порог." : " Расчёт не ниже минимума, поэтому порог не поднимает платёж."}
            {commissioned > 0 ? (
              <>
                {" "}
                Сданные <span className="num">{commissioned}</span> в расчёт не передаются.
                {mixed !== due ? (
                  <>
                    {" "}
                    Если сложить их со строящимися, вышло бы <span className="num">{somoniWords(mixed)}</span>.
                  </>
                ) : null}
              </>
            ) : (
              " Сейчас сданных квартир 0. Впишите число: к оплате это ничего не прибавит."
            )}
          </p>
        </div>
      </div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <tr className="border-t border-line first:border-t-0">
      <th className="h-11 whitespace-nowrap pr-3 text-left font-normal text-secondary">{label}</th>
      <td className="num whitespace-nowrap text-right text-ink">{value}</td>
    </tr>
  );
}
