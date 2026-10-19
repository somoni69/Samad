"use client";

import { useState, type CSSProperties } from "react";
import { annualLicenseFee, formatMoney } from "@wedom/shared";
import { NumberField } from "@wedom/ui";
import { CARD_SHADOW, rangeFill } from "@/features/marketing/frame";
import { Reveal } from "@/features/marketing/motion";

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
    <section id="calc" className="scroll-mt-16">
      <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        <Reveal>
          <h2 className="text-[24px] text-ink md:text-[30px]">Расчёт на год</h2>
          <p className="mt-3 max-w-2xl text-[14px] leading-6 text-secondary">
            Ползунок и поле задают квартиры в стройке. К оплате идёт большая из двух сумм: расчёт и минимум. Сданные квартиры в эту сумму не входят.
          </p>
        </Reveal>
        <Reveal index={1} className="mt-5">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-stretch">
            <div className="rounded-md border border-line bg-surface p-5" style={{ boxShadow: CARD_SHADOW }}>
              <div className="flex items-end justify-between gap-4">
                <label className="block text-[13px] font-medium text-ink" htmlFor="active-units">
                  Квартиры в стройке
                </label>
                <span className="num text-[32px] font-medium leading-none text-navy">{active}</span>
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
            <div className="rounded-md bg-navy p-5 text-white">
              <div className="text-[13px] text-navy-soft">К оплате</div>
              <div className="num mt-1 text-[32px] font-medium leading-tight tracking-[-0.02em] md:text-[36px]" aria-live="polite">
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
        </Reveal>
        <Reveal index={2} className="mt-5">
          <p className="max-w-2xl text-[14px] leading-6 text-secondary">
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
        </Reveal>
      </div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <tr className="border-t border-navy-line first:border-t-0">
      <th className="h-10 pr-3 text-left font-normal text-navy-soft">{label}</th>
      <td className="num text-right text-white">{value}</td>
    </tr>
  );
}
