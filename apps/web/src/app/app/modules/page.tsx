"use client";

import { canSee, moduleLicensed, MODULES, NAV_GROUPS } from "@wedom/shared";
import { Badge, PageHeader, Panel, Switch } from "@wedom/ui";
import { run } from "@/lib/action-feedback";
import { useDataMode } from "@/lib/data-mode";
import { useLicence } from "@/lib/licence";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";

export default function ModulesPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const can = useCan("modules");
  const allowed = canSee(state.role, "modules");
  const live = useDataMode() === "live";
  const { licence } = useLicence();
  // В демо лицензии нет; в CRM раздел вне купленных пакетов включает только Samad.
  const bought = (key: string) => !live || moduleLicensed(licence, key);

  return (
    <>
      <PageHeader title="Центр модулей" description="Выключение убирает раздел из меню. Системные модули закреплены." />
      {allowed ? (
        <>
          {NAV_GROUPS.map((group) => {
            const items = MODULES.filter((item) => item.group === group.id);
            if (!items.length) return null;
            return (
              <section key={group.id} className="mb-4">
                <h2 className="mb-2 text-[12px] font-medium text-muted">{group.title}</h2>
                <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                  {items.map((item) => {
                    const on = state.modules[item.key] !== false;
                    return (
                      <Panel key={item.key} className={item.toggleable ? "p-3" : "bg-subtle p-3"}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 text-[13px] font-medium leading-6 text-ink">{item.title}</div>
                          {!bought(item.key) ? (
                            <Badge>Не подключён</Badge>
                          ) : item.toggleable ? (
                            can.edit ? (
                              <Switch
                                checked={on}
                                aria-label={`${item.title}: ${on ? "включён" : "выключен"}`}
                                onChange={async (value) => {
                                  await run(actions.toggleModule(item.key, value));
                                }}
                              />
                            ) : (
                              <Badge tone={on ? "sold" : "neutral"}>{on ? "Включён" : "Скрыт"}</Badge>
                            )
                          ) : (
                            <Badge>Системный</Badge>
                          )}
                        </div>
                      </Panel>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </>
      ) : (
        <Panel className="px-4 py-6 text-[13px] text-secondary">Нет прав на этот раздел. Их выдаёт директор во вкладке «Права ролей».</Panel>
      )}
    </>
  );
}
