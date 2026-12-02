"use client";

import type { ReactNode } from "react";
import { moduleLicensed, PACKAGES, packageOf } from "@wedom/shared";
import { Panel } from "@wedom/ui";
import { useLicence } from "@/lib/licence";
import { useCan } from "@/lib/permissions";

export function CrmScreenGuard({ moduleKey, children }: { moduleKey: string; children: ReactNode }) {
  const can = useCan(moduleKey);
  const { licence } = useLicence();
  if (can.view) return <>{children}</>;
  // Вне лицензии права роли не помогут: говорим прямо, что раздел подключает Samad, а не директор.
  if (licence && !moduleLicensed(licence, moduleKey)) {
    const pkg = PACKAGES.find((item) => item.id === packageOf(moduleKey));
    return (
      <Panel className="px-4 py-6 text-[13px] text-secondary">
        Раздел не входит в лицензию компании{pkg ? ` (пакет «${pkg.title}»)` : ""}. Подключить его можно у Samad: напишите своему менеджеру.
      </Panel>
    );
  }
  return (
    <Panel className="px-4 py-6 text-[13px] text-secondary">
      Нет прав на этот раздел. Их выдаёт директор во вкладке «Права ролей».
    </Panel>
  );
}
