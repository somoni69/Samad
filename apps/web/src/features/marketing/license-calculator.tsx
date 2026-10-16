"use client";

import { useState } from "react";
import { annualLicenseFee, formatMoney } from "@wedom/shared";
import { NumberField } from "@wedom/ui";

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
      <div className="mx-auto max-w-6xl px-5 py-8">
        <h2 className="text-[18px] font-semibold tracking-tight text-ink">Расчёт на год</h2>
        <p className="mt-2 max-w-2xl text-[14px] leading-6 text-secondary">
          Ползунок и поле задают квартиры в стройке. К оплате идёт большая из двух сумм: расчёт и минимум. Сданные квартиры в эту сумму не входят.
        </p>
        <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div className="max-w-md">
            <label className="block text-[12px] text-secondary" htmlFor="active-units">
              Квартиры в стройке
            </label>
            <input
              id="active-units"
              type="range"
              min={20}
              max={400}
              step={1}
              value={active}
              onChange={(event) => setActiveText(event.target.value)}
              className="mt-2 h-11 w-full md:h-5"
              style={{ accentColor: "#2B5ED3" }}
            />
            <div className="mt-1 flex justify-between text-[12px] text-muted">
              <span className="num">20</span>
              <span className="num">400</span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 [&_input]:h-11 md:[&_input]:h-8">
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
          <div className="border border-line bg-surface" style={{ borderRadius: 6 }}>
            <table className="w-full text-left text-[13px]">
              <tbody>
                <Row label="Квартир в стройке" value={String(active)} />
                <Row label="Сданные квартиры" value={`${commissioned} · 0 с.`} />
                <Row label="Цена за квартиру в год" value={somoni(unitPrice)} />
                <Row label="Расчёт" value={somoni(calculated)} />
                <Row label="Минимум" value={somoni(minimum)} />
                <Row label="К оплате" value={somoni(due)} strong />
              </tbody>
            </table>
          </div>
        </div>
        <p className="mt-4 max-w-2xl text-[14px] leading-6 text-secondary">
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
    </section>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <tr className="border-t border-line first:border-t-0">
      <th className={`h-9 px-3 text-left ${strong ? "font-medium text-ink" : "font-normal text-secondary"}`}>{label}</th>
      <td className={`num px-3 text-right ${strong ? "text-[16px] font-medium text-ink" : "text-ink"}`} aria-live={strong ? "polite" : undefined}>
        {value}
      </td>
    </tr>
  );
}
