"use client";

import { useMemo, useState } from "react";
import { canSee, MODULES, NAV_GROUPS, ROLE_LABEL, type Role } from "@wedom/shared";
import { useDemo } from "@/lib/use-demo";
import { CARD_SHADOW, TextLink } from "@/features/marketing/frame";

/* Несколько ООО и жилых комплексов в одном окне. */

const COMPANIES: { id: string; name: string; projects: string[] }[] = [
  { id: "c1", name: "ООО Демо-Строй", projects: ["prj-park", "prj-example"] },
  { id: "c2", name: "ООО Душанбе Групп", projects: ["prj-sample"] },
];

export function CompaniesSlice() {
  const state = useDemo();
  const [companyId, setCompanyId] = useState(COMPANIES[0].id);
  const company = COMPANIES.find((item) => item.id === companyId) ?? COMPANIES[0];

  const rows = useMemo(() => {
    return company.projects.map((projectId) => {
      const project = state.projects.find((item) => item.id === projectId);
      const blocks = state.blocks.filter((item) => item.projectId === projectId);
      const units = state.units.filter(
        (unit) => unit.projectId === projectId && unit.category !== "parking" && unit.category !== "storage",
      );
      const sold = units.filter((unit) => unit.status === "sold" || unit.status === "installment").length;
      const txs = state.cashTx.filter(
        (tx) => tx.projectId === projectId && tx.status === "posted" && (tx.type === "income" || tx.type === "expense"),
      );
      const incomeUsd = txs.filter((tx) => tx.type === "income").reduce((sum, tx) => sum + tx.amountUsd, 0);
      const expenseUsd = txs.filter((tx) => tx.type === "expense").reduce((sum, tx) => sum + tx.amountUsd, 0);
      return {
        id: projectId,
        label: `${project?.name ?? ""}`,
        commissioned: blocks.every((block) => block.constructionStatus === "commissioned"),
        units: units.length,
        sold,
        soldPercent: units.length ? Math.round((sold / units.length) * 100) : 0,
        incomeUsd,
        expenseUsd,
      };
    });
  }, [company, state]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Компания">
        {COMPANIES.map((item) => {
          const active = item.id === companyId;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCompanyId(item.id)}
              className={`inline-flex h-11 items-center gap-2 border px-3.5 text-[13px] transition-colors duration-[120ms] ease-out md:h-9 ${
                active ? "border-navy bg-tint font-medium text-navy" : "border-line bg-surface text-secondary hover:border-strong hover:text-ink"
              }`}
              style={{ borderRadius: 6 }}
            >
              {item.name}
              <span className="num text-[12px] text-muted">{item.projects.length}</span>
            </button>
          );
        })}
        <span className="ml-auto hidden items-center gap-2 text-[12px] text-muted sm:flex">
          <span className="inline-block h-2 w-2 rounded-full bg-navy" aria-hidden />
          селектор в углу, открытый раздел остаётся
        </span>
      </div>
      <div key={companyId} className="wedom-swap mt-3 overflow-x-auto border border-line bg-surface" style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}>
        <table className="w-full min-w-[640px] text-left text-[13px]">
          <thead className="bg-subtle text-[12px] font-medium text-secondary">
            <tr>
              {["Жилой комплекс", "Статус", "Квартир", "Продано", "Приход, $", "Расход, $"].map((cell) => (
                <th key={cell} className="h-10 px-3 font-medium">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-line">
                <td className="h-11 px-3 font-medium text-ink">{row.label}</td>
                <td className="px-3">
                  <span
                    className={`inline-flex h-[22px] items-center border px-2 text-[12px] font-medium leading-none ${
                      row.commissioned ? "border-[#15803D] bg-[#DCFCE7] text-[#14532D]" : "border-line bg-subtle text-secondary"
                    }`}
                    style={{ borderRadius: 4 }}
                  >
                    {row.commissioned ? "Сдан" : "В стройке"}
                  </span>
                </td>
                <td className="num px-3">{row.units}</td>
                <td className="num px-3">
                  {row.sold} · {row.soldPercent}%
                </td>
                <td className="num px-3">{incomeUsdText(row.incomeUsd)}</td>
                <td className="num px-3">{incomeUsdText(row.expenseUsd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-2xl text-[13px] leading-6 text-secondary">
        Касса у каждого комплекса своя: приходы и расходы по одному дому не смешиваются с другим, в отчёте видно, где
        деньги. ЖК не входит в счёт: тариф считает квартиры, а не дома.
      </p>
      <div className="mt-3">
        <TextLink href="/app/projects">Открыть проекты в демо</TextLink>
      </div>
    </div>
  );
}

function incomeUsdText(value: number) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(Math.round(value));
}

/* Каждый видит своё: роли. */

const ROLE_NOTE: Record<Role, string> = {
  director: "Видит всё: продажи, кассу, склад, стройку, отчёты и правила. Пользователей и модули включает сам.",
  accountant: "Финансы, договоры, платежи и отчёты. Лидов и склада не видит.",
  cashier: "Касса, платежи, приходы и счета. Зарплат и договоров коллег нет.",
  sales_head: "Лиды, клиенты, договоры, шахматка и отчёты своего отдела.",
  sales_manager: "Свой конвейер: лиды, клиенты, платежи, договоры и шахматка.",
  supply: "Склад, заявки, накладные, контрагенты и кредиторка.",
  storekeeper: "Остатки, заявки и накладные. Денежных разделов нет.",
  foreman: "График стройки, заявки на склад и объекты, за которые отвечает.",
  housing: "Квартплата сданного дома, заявки жильцов и их клиенты.",
};

const ROLE_LIST = Object.keys(ROLE_LABEL) as Role[];

export function RolesSlice() {
  const [role, setRole] = useState<Role>("cashier");
  const visible = MODULES.filter((item) => canSee(role, item.key));
  const groups = NAV_GROUPS.filter((group) => visible.some((item) => item.group === group.id));

  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Роль">
        {ROLE_LIST.map((item) => {
          const active = item === role;
          return (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setRole(item)}
              className={`inline-flex h-11 items-center border px-3 text-[13px] transition-colors duration-[120ms] ease-out md:h-9 ${
                active ? "border-navy bg-tint font-medium text-navy" : "border-line bg-surface text-secondary hover:border-strong hover:text-ink"
              }`}
              style={{ borderRadius: 6 }}
            >
              {ROLE_LABEL[item]}
            </button>
          );
        })}
      </div>
      <div key={role} className="wedom-swap mt-3 border border-line bg-surface" style={{ borderRadius: 6, boxShadow: CARD_SHADOW }}>
        <div className="border-b border-line px-4 py-3">
          <span className="text-[14px] font-medium text-ink">{ROLE_LABEL[role]}</span>
          <span className="num ml-2 text-[13px] text-secondary">{visible.length} разделов из {MODULES.length}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 px-4 py-3">
          {groups.map((group) => (
            <span
              key={group.id}
              className="inline-flex h-7 items-center border border-tint-line bg-tint px-2.5 text-[12px] font-medium text-navy"
              style={{ borderRadius: 4 }}
            >
              {group.title}
            </span>
          ))}
        </div>
        <p className="border-t border-line px-4 py-3 text-[13px] leading-6 text-secondary">{ROLE_NOTE[role]}</p>
      </div>
      <p className="mt-3 max-w-2xl text-[13px] leading-6 text-secondary">
        Права выдаются по роли и по жилому комплексу: менеджер работает со своим объектом, кассир не видит зарплат,
        директор видит всё. Доступ выдаёт администратор компании, а не мы.
      </p>
    </div>
  );
}
