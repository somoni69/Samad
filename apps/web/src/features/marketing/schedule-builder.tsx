"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { TODAY, addMonths, buildEqualSchedule, formatDate, formatMoney } from "@wedom/shared";
import { CARD_SHADOW, rangeFill } from "@/features/marketing/frame";

const ROW_LIMIT = 8;

export function ScheduleBuilder() {
  const [amount, setAmount] = useState(120_000);
  const [months, setMonths] = useState(12);
  const rows = useMemo(() => buildEqualSchedule(amount, months, addMonths(TODAY, 1)), [amount, months]);
  const visible = rows.slice(0, ROW_LIMIT);
  const hidden = rows.length - visible.length;
  const last = rows[rows.length - 1];

  return (
    <div className="border border-line bg-surface" style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}>
      <ul className="grid sm:grid-cols-2">
        <li className="border-line p-4 pb-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Цена квартиры</span>
            <span className="num shrink-0 whitespace-nowrap text-[15px] font-medium text-ink">{formatMoney(amount, "TJS")}</span>
          </div>
          <input
            type="range"
            min={30_000}
            max={300_000}
            step={10_000}
            value={amount}
            onChange={(event) => setAmount(Number(event.target.value))}
            aria-label="Цена квартиры в сомони"
            className="wedom-range mt-1.5 w-full"
            style={{ "--range-fill": rangeFill(30_000, 300_000, amount) } as CSSProperties}
          />
          <div className="num mt-0 flex justify-between text-[11px] text-muted">
            <span>30 000</span>
            <span>300 000</span>
          </div>
        </li>
        <li className="border-line border-t p-4 pb-1.5 sm:border-l sm:border-t-0">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Срок рассрочки</span>
            <span className="num shrink-0 whitespace-nowrap text-[15px] font-medium text-ink">{months} мес</span>
          </div>
          <input
            type="range"
            min={6}
            max={24}
            step={1}
            value={months}
            onChange={(event) => setMonths(Number(event.target.value))}
            aria-label="Срок рассрочки в месяцах"
            className="wedom-range mt-1.5 w-full"
            style={{ "--range-fill": rangeFill(6, 24, months) } as CSSProperties}
          />
          <div className="num mt-0 flex justify-between text-[11px] text-muted">
            <span>6</span>
            <span>24</span>
          </div>
        </li>
      </ul>

      <div className="border-t border-line px-4 pb-4 pt-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
            Предпросмотр графика · равными долями
          </span>
          <span className="num text-[12px] text-muted">{formatDate(rows[0].dueDate)}</span>
        </div>
        <table key={`${amount}-${months}`} className="wedom-swap mt-2 w-full text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.08em] text-muted">
              <th className="py-1.5 font-medium">№</th>
              <th className="py-1.5 font-medium">Срок</th>
              <th className="py-1.5 text-right font-medium">План, с.</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.installmentNumber} className="border-b border-line/70 last:border-b-0">
                <td className="num whitespace-nowrap py-1.5 pr-2 text-muted">
                  {String(row.installmentNumber).padStart(2, "0")}
                </td>
                <td className="whitespace-nowrap py-1.5 pr-2 text-ink">{formatDate(row.dueDate)}</td>
                <td className="num whitespace-nowrap py-1.5 text-right font-medium text-ink">
                  {formatMoney(row.plannedAmount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {hidden > 0 ? (
          <p className="text-[12px] text-secondary">
            И ещё <span className="num">{hidden}</span> взносов по{" "}
            <span className="num whitespace-nowrap">{formatMoney(rows[0].plannedAmount)}</span> до{" "}
            <span className="num whitespace-nowrap">{formatDate(last.dueDate)}</span>
          </p>
        ) : (
          <p className="text-[12px] text-secondary">
            Последний взнос <span className="num whitespace-nowrap">{formatDate(last.dueDate)}</span>
          </p>
        )}
      </div>
    </div>
  );
}
