"use client";

import Link from "next/link";
import { Icon } from "@/components/icons/icon";
import { ASSISTANT_STEPS, currentRate } from "@wedom/shared";
import { PageHeader, Panel } from "@wedom/ui";
import { useAppHref } from "@/lib/data-mode";
import { useDemo } from "@/lib/use-demo";

const STEP_LINKS: { href: string; label: string }[] = [
  { href: "/app/projects", label: "Проекты" },
  { href: "/app/cashbox", label: "Касса" },
  { href: "/app/chess", label: "Шахматка и фасад" },
  { href: "/app/rules", label: "Правила" },
  { href: "/app/client-portal", label: "Кабинет клиента" },
];

export default function AssistantPage() {
  const state = useDemo();
  const appHref = useAppHref();
  // The checklist reflects the tenant's own data, so a step completes itself as soon as the work exists.
  const done = [
    state.projects.length > 0,
    state.accounts.length > 0 && currentRate(state) !== null,
    state.contracts.length > 0,
    state.rules.some((rule) => rule.active && rule.notifyInApp),
    state.clients.some((client) => client.portalActive),
  ];
  const ready = done.filter(Boolean).length;
  return (
    <>
      <PageHeader title="Помощник" description={`Запуск учёта: объект, касса, договор, правила, кабинет. Готово: ${ready} из 5.`} />
      <ol className="grid gap-2">
        {ASSISTANT_STEPS.map((step, index) => {
          const link = STEP_LINKS[index];
          const marker = (
            <div
              aria-label={done[index] ? `Шаг пройден: ${step.title}` : `Шаг ${index + 1}: ${step.title}`}
              className={`num flex h-7 w-7 shrink-0 items-center justify-center border text-[13px] font-medium ${done[index] ? "border-line bg-ok-bg text-ok-ink" : "border-line bg-subtle text-ink"}`}
              style={{ borderRadius: "var(--r-ctl)" }}
            >
              {done[index] ? <Icon name="check" size={14} aria-hidden /> : index + 1}
            </div>
          );
          // Пройденный шаг сжимается в строку: длинное описание нужно тому, что ещё впереди.
          if (done[index]) {
            return (
              <li key={step.title}>
                <Panel className="flex items-center gap-3 px-3 py-2">
                  {marker}
                  <span className="min-w-0 truncate text-[13px] font-medium text-ink">{step.title}</span>
                  <span className="text-[12px] font-medium text-ok-ink">сделано</span>
                  {link ? (
                    <Link href={appHref(link.href)} className="ml-auto inline-flex min-h-10 shrink-0 items-center text-[13px] font-medium text-navy md:min-h-0">
                      Открыть
                    </Link>
                  ) : null}
                </Panel>
              </li>
            );
          }
          return (
            <li key={step.title}>
              <Panel className="flex gap-3 p-3">
                {marker}
                <div className="min-w-0">
                  <span className="text-[13px] font-medium text-ink">{step.title}</span>
                  <p className="mt-1 text-[13px] leading-5 text-secondary">{step.text}</p>
                  {link ? (
                    <Link href={appHref(link.href)} className="mt-2 inline-flex items-center gap-2 text-[13px] font-medium text-navy">
                      Открыть раздел «{link.label}»
                    </Link>
                  ) : null}
                </div>
              </Panel>
            </li>
          );
        })}
      </ol>
    </>
  );
}
