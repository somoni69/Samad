"use client";

import { canSee, MODULES, NAV_GROUPS } from "@wedom/shared";
import { Badge, KpiGrid, PageHeader, Panel, Switch } from "@wedom/ui";
import { run } from "@/lib/action-feedback";
import { useAppHref } from "@/lib/data-mode";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";

export default function ModulesPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const appHref = useAppHref();
  const can = useCan("modules");
  const allowed = canSee(state.role, "modules");
  const toggleable = MODULES.filter((item) => item.toggleable);
  const enabled = toggleable.filter((item) => state.modules[item.key] !== false).length;

  return (
    <>
      <PageHeader title="Центр модулей" description="Выключение убирает раздел из меню. Системные модули закреплены." />
      {allowed ? (
        <>
          <KpiGrid
            items={[
              { label: "В меню", value: String(enabled) },
              { label: "Скрыто", value: String(toggleable.length - enabled) },
              { label: "Системные", value: String(MODULES.length - toggleable.length) },
            ]}
          />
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
                      <Panel key={item.key} className={item.toggleable ? "flex flex-col gap-2 p-3" : "flex flex-col gap-2 bg-subtle p-3"}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[13px] font-medium text-ink">{item.title}</div>
                            <div className="num mt-0.5 text-[12px] text-muted">{appHref(item.href)}</div>
                          </div>
                          {item.toggleable ? (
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
                        <div className="text-[12px] text-secondary">
                          {item.toggleable
                            ? on
                              ? "Показан в меню"
                              : "Скрыт из меню"
                            : "Закреплён в меню, отключение недоступно"}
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
