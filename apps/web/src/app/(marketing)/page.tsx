"use client";

import Link from "next/link";
import { Badge, STATUS_LABEL, type BadgeTone } from "@wedom/ui";
import { MODULES, NAV_GROUPS, RELEASES, formatArea, formatMoney, licenseOf, projectSummary, unitTotal } from "@wedom/shared";
import { useDemo } from "@/lib/use-demo";

export default function HomePage() {
  const state = useDemo();
  const license = licenseOf(state);
  const summary = projectSummary(state);
  const preview = state.units.filter((unit) => unit.blockId === "blk-park-a" && unit.floor >= 5);
  const floors = [...new Set(preview.map((unit) => unit.floor))].sort((a, b) => b - a);

  return (
    <main data-wedom-home>
      <section className="border-b border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-start">
          <div>
            <h1 className="max-w-xl text-[40px] font-semibold leading-[1.12] tracking-[-0.03em] text-ink">
              Весь дом на одних цифрах
            </h1>
            <p className="mt-4 max-w-lg text-[16px] leading-7 text-secondary">
              Шахматка, договоры, касса в долларах и сомони, склад и квартплата сданного дома. Без регистрации в демо.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/app/today" className="inline-flex h-10 items-center bg-navy px-4 text-[14px] font-medium text-white" style={{ borderRadius: 6 }}>
                Открыть демо
              </Link>
              <Link href="/pricing" className="inline-flex h-10 items-center border border-line bg-surface px-4 text-[14px] text-ink" style={{ borderRadius: 6 }}>
                Посчитать лицензию
              </Link>
            </div>
            <dl className="mt-8 grid grid-cols-3 border border-line" style={{ borderRadius: 6 }}>
              <Stat label="Квартир в стройке" value={String(license.activeUnits)} />
              <Stat label="Лицензия в год" value={`${license.annual.toLocaleString("ru-RU")} с.`} />
              <Stat label="Сданные дома" value={`${license.commissionedUnits} кв. · 0 с.`} />
            </dl>
          </div>
          <div className="border border-line bg-canvas p-3" style={{ borderRadius: 6 }}>
            <div className="mb-2 flex items-center justify-between text-[12px] text-secondary">
              <span>ЖК Демо-Парк · Блок А</span>
              <span className="num">этажи 5–9</span>
            </div>
            <div className="space-y-1">
              {floors.map((floor) => (
                <div key={floor} className="flex items-center gap-1">
                  <div className="num w-8 shrink-0 text-[11px] text-muted">эт. {floor}</div>
                  <div className="flex flex-wrap gap-1">
                    {preview
                      .filter((unit) => unit.floor === floor)
                      .map((unit) => (
                        <div
                          key={unit.id}
                          title={`${unit.unitNumber} · ${formatArea(unit.areaSqm)} · ${formatMoney(unitTotal(unit), unit.currency)}`}
                          className="flex h-7 w-10 items-center justify-center border text-[10px]"
                          style={{
                            borderRadius: 4,
                            background: tone(unit.status).background,
                            borderColor: tone(unit.status).border,
                            color: tone(unit.status).color,
                            boxShadow: unit.status === "available" ? "inset 2px 0 0 #0F766E" : undefined,
                          }}
                        >
                          <span className="num">{unit.unitNumber.slice(-2)}</span>
                        </div>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-8">
        <h2 className="text-[18px] font-semibold tracking-tight text-ink">28 модулей, семь контуров</h2>
        <div className="mt-4 grid border border-line bg-surface md:grid-cols-2" style={{ borderRadius: 6 }}>
          {NAV_GROUPS.map((group) => (
            <div key={group.id} className="border-b border-line p-4 last:border-b-0 md:odd:border-r">
              <h3 className="text-[13px] font-medium text-ink">{group.title}</h3>
              <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-secondary">
                {MODULES.filter((item) => item.group === group.id).map((item) => (
                  <li key={item.key}>{item.title}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-5 py-8">
          <h2 className="text-[18px] font-semibold tracking-tight text-ink">Сводка демо-объектов</h2>
          <div className="mt-4 overflow-auto border border-line">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-subtle text-[12px] font-medium text-secondary">
                <tr>
                  {["Объект", "Фонд", "Продано", "Свободно", "Договоры", "Оплачено", "Долг"].map((cell) => (
                    <th key={cell} className="h-9 px-2 font-medium">{cell}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {summary.map((row) => (
                  <tr key={row.id} className="border-t border-line">
                    <td className="h-9 px-2">{row.label}</td>
                    <td className="num px-2">{row.fundCount} / {row.fundArea.toLocaleString("ru-RU")} м²</td>
                    <td className="num px-2">{row.soldCount} · {row.soldPercent}%</td>
                    <td className="num px-2">{row.freeCount}</td>
                    <td className="num px-2">{formatMoney(row.contractSumUsd, "USD")}</td>
                    <td className="num px-2">{formatMoney(row.paidUsd, "USD")}</td>
                    <td className="num px-2">{formatMoney(row.debtUsd, "USD")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-5 py-8 md:grid-cols-[minmax(0,1fr)_280px]">
        <div>
          <h2 className="text-[18px] font-semibold tracking-tight text-ink">Как устроен тариф</h2>
          <p className="mt-2 max-w-2xl text-[14px] leading-6 text-secondary">
            {license.pricePerUnit} сомони в год за квартиру в строящемся блоке. Минимум {license.minimum.toLocaleString("ru-RU")} сомони.
            После статуса «Сдан» квартиры этого блока стоят 0 сомони, архив и ЖКХ остаются.
            Сейчас расчёт {license.calculated.toLocaleString("ru-RU")} с., к оплате {license.annual.toLocaleString("ru-RU")} с.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {(["available", "reserved", "installment", "sold"] as const).map((status) => (
              <Badge key={status} tone={status as BadgeTone}>{STATUS_LABEL[status]}</Badge>
            ))}
          </div>
        </div>
        <div className="border border-line bg-surface p-4" style={{ borderRadius: 6 }}>
          <h2 className="text-[13px] font-medium text-ink">Журнал</h2>
          <ul className="mt-3 space-y-3">
            {RELEASES.map((release) => (
              <li key={release.version}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[13px] text-ink">{release.title}</span>
                  <span className="num text-[12px] text-muted">{release.version}</span>
                </div>
                <div className="text-[12px] text-secondary">{release.date.split("-").reverse().join(".")}</div>
              </li>
            ))}
          </ul>
          <Link href="/changelog" className="mt-3 inline-block text-[13px] text-navy">
            Весь журнал
          </Link>
        </div>
      </section>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-l border-line px-3 py-2 first:border-l-0">
      <dt className="text-[12px] text-secondary">{label}</dt>
      <dd className="num mt-1 text-[16px] text-ink">{value}</dd>
    </div>
  );
}

function tone(status: string) {
  if (status === "reserved") return { background: "#FEF9C3", border: "#CA8A04", color: "#713F12" };
  if (status === "installment") return { background: "#E0F2FE", border: "#0369A1", color: "#0C4A6E" };
  if (status === "sold") return { background: "#DCFCE7", border: "#15803D", color: "#14532D" };
  return { background: "#FFFFFF", border: "#94A3B8", color: "#1E293B" };
}
