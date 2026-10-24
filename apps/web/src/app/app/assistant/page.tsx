"use client";

import Link from "next/link";
import { ASSISTANT_STEPS } from "@wedom/shared";
import { PageHeader, Panel } from "@wedom/ui";
import { useAppHref } from "@/lib/data-mode";

const STEP_LINKS: { href: string; label: string }[] = [
  { href: "/app/projects", label: "Проекты" },
  { href: "/app/cashbox", label: "Касса" },
  { href: "/app/chess", label: "Шахматка и фасад" },
  { href: "/app/rules", label: "Правила" },
  { href: "/app/client-portal", label: "Кабинет клиента" },
];

export default function AssistantPage() {
  const appHref = useAppHref();
  return (
    <>
      <PageHeader title="Помощник" description="Запуск учёта: объект, касса, договор, правила, кабинет." />
      <ol className="grid gap-2">
        {ASSISTANT_STEPS.map((step, index) => {
          const link = STEP_LINKS[index];
          return (
            <li key={step.title}>
              <Panel className="flex gap-3 p-3">
                <div
                  className="num flex h-7 w-7 shrink-0 items-center justify-center border border-line bg-subtle text-[13px] font-medium text-ink"
                  style={{ borderRadius: 2 }}
                >
                  {index + 1}
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-ink">{step.title}</div>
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
