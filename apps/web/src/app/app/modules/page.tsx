"use client";

import { useState } from "react";
import { canSee, moduleLicensed, MODULES, NAV_GROUPS } from "@wedom/shared";
import { PageHeader, Panel, Switch } from "@wedom/ui";
import { run } from "@/lib/action-feedback";
import { useDataMode } from "@/lib/data-mode";
import { useLicence } from "@/lib/licence";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";

// Подписи групп — те же, что у входов в левой колонке: человек ищет «Продажи», а не «Отдел продаж».
const GROUP_LABEL: Record<string, string> = {
  general: "Главная",
  sales: "Продажи",
  warehouse: "Склад",
  construction: "Стройка",
  finance: "Финансы",
  directories: "Справочник",
  system: "Система",
};

export default function ModulesPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const can = useCan("modules");
  const allowed = canSee(state.role, "modules");
  const live = useDataMode() === "live";
  const { licence } = useLicence();
  const [pending, setPending] = useState<string | null>(null);
  // В демо лицензии нет; в CRM раздел вне купленных пакетов включает только Samad.
  const bought = (key: string) => !live || moduleLicensed(licence, key);

  // Группа, где выключить нечего («Система»), на экране только шумит: про неё сказано в описании.
  const groups = NAV_GROUPS.map((group) => ({ ...group, items: MODULES.filter((item) => item.group === group.id) })).filter((group) =>
    group.items.some((item) => item.toggleable),
  );

  async function toggle(key: string, value: boolean) {
    if (pending) return;
    setPending(key);
    try {
      await run(actions.toggleModule(key, value));
    } finally {
      setPending(null);
    }
  }

  return (
    <>
      <PageHeader title="Центр модулей" description="Выключенный раздел пропадает из меню у всех сотрудников. «Уведомления» и разделы «Системы» выключить нельзя." />
      {allowed ? (
        <div className="grid gap-4">
          {groups.map((group) => {
            const licensed = group.items.every((item) => bought(item.key));
            const off = group.items.filter((item) => item.toggleable && state.modules[item.key] === false).length;
            return (
              <section key={group.id} aria-labelledby={`modules-${group.id}`}>
                <div className="mb-2 flex flex-wrap items-baseline gap-x-2">
                  <h2 id={`modules-${group.id}`} className="text-[13px] font-semibold text-ink">
                    {GROUP_LABEL[group.id] ?? group.title}
                  </h2>
                  {!licensed ? (
                    <span className="text-[12px] text-muted">не входит в лицензию — подключает Samad</span>
                  ) : off ? (
                    <span className="text-[12px] text-muted">выключено: {off}</span>
                  ) : null}
                </div>
                <Panel className={licensed ? "overflow-hidden px-4" : "overflow-hidden bg-subtle px-4"}>
                  <ul className="-mb-px grid gap-x-8 md:grid-cols-2">
                    {group.items.map((item) => {
                      const on = state.modules[item.key] !== false;
                      return (
                        <li
                          key={item.key}
                          className="flex min-h-11 items-center justify-between gap-3 border-b border-line py-2"
                        >
                          <span className={licensed && on ? "min-w-0 text-[13px] text-ink" : "min-w-0 text-[13px] text-secondary"}>
                            {item.title}
                          </span>
                          {!licensed ? null : !item.toggleable ? (
                            <span className="text-[12px] text-muted">всегда</span>
                          ) : can.edit ? (
                            <Switch
                              checked={on}
                              disabled={pending !== null}
                              aria-label={`${item.title}: ${on ? "включён" : "выключен"}`}
                              onChange={(value) => void toggle(item.key, value)}
                            />
                          ) : (
                            <span className="text-[12px] text-muted">{on ? "включён" : "скрыт"}</span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </Panel>
              </section>
            );
          })}
        </div>
      ) : (
        <Panel className="px-4 py-6 text-[13px] text-secondary">Нет прав на этот раздел. Их выдаёт директор во вкладке «Права ролей».</Panel>
      )}
    </>
  );
}
