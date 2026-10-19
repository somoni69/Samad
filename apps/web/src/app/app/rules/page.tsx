"use client";

import { useEffect, useState } from "react";
import { canSee, type RuleEvent } from "@wedom/shared";
import { Badge, KpiGrid, NumberField, PageHeader, Panel, Switch } from "@wedom/ui";
import { parseDecimal } from "@/features/directories/parse";
import { run } from "@/lib/action-feedback";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";

const EVENT_LABEL: Record<RuleEvent, string> = {
  payment_liquidated: "Ликвидация платежа",
  cash_order_liquidated: "Ликвидация ордера",
  large_expense: "Крупный расход",
  large_income: "Крупный приход",
  installment_overdue: "Просрочка рассрочки",
};

const THRESHOLD_EVENTS = new Set<RuleEvent>(["large_expense", "large_income"]);

export default function RulesPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const can = useCan("rules");
  const allowed = canSee(state.role, "rules");
  const active = state.rules.filter((rule) => rule.active).length;

  return (
    <>
      <PageHeader title="Правила" description="Уведомления директору по событиям кассы и рассрочки." />
      {allowed ? (
        <>
          <KpiGrid
            items={[
              { label: "Правила", value: String(state.rules.length) },
              { label: "Включено", value: String(active) },
              { label: "Выключено", value: String(state.rules.length - active) },
            ]}
          />
          <div className="grid gap-2">
            {state.rules.map((rule) => (
              <Panel key={rule.id} className="flex flex-wrap items-end justify-between gap-3 p-3">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-ink">{EVENT_LABEL[rule.eventType]}</div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {rule.notifyInApp ? <Badge>В приложении</Badge> : null}
                    {rule.notifyWhatsapp ? <Badge>WhatsApp</Badge> : null}
                    {rule.notifyTelegram ? <Badge>Telegram</Badge> : null}
                    {can.edit ? null : <Badge tone={rule.active ? "sold" : "neutral"}>{rule.active ? "Включено" : "Выключено"}</Badge>}
                  </div>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  {THRESHOLD_EVENTS.has(rule.eventType) ? <ThresholdField id={rule.id} value={rule.thresholdUsd} disabled={!can.edit} /> : null}
                  {can.edit ? (
                    <Switch
                      checked={rule.active}
                      aria-label={EVENT_LABEL[rule.eventType]}
                      onChange={async (value) => {
                        await run(actions.toggleRule(rule.id, value));
                      }}
                    />
                  ) : null}
                </div>
              </Panel>
            ))}
          </div>
        </>
      ) : (
        <Panel className="px-4 py-6 text-[13px] text-secondary">Нет прав на этот раздел. Их выдаёт директор во вкладке «Права ролей».</Panel>
      )}
    </>
  );
}

function ThresholdField({ id, value, disabled }: { id: string; value: number | null; disabled?: boolean }) {
  const actions = useDemoActions();
  const [raw, setRaw] = useState(value == null ? "" : String(value));

  useEffect(() => {
    setRaw(value == null ? "" : String(value));
  }, [value]);

  async function commit() {
    const next = parseDecimal(raw);
    if (next == null || next < 0) {
      setRaw(value == null ? "" : String(value));
      return;
    }
    const result = await run(actions.setRuleThreshold(id, next));
    // A refused write leaves the store untouched, so the field must show the saved number again.
    if (!result.ok) setRaw(value == null ? "" : String(value));
  }

  return (
    <NumberField
      label="Порог, USD"
      className="w-40"
      value={raw}
      disabled={disabled}
      onChange={(event) => setRaw(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}
