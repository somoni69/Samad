"use client";

import type { ReactNode } from "react";
import { Panel } from "@wedom/ui";
import { useCan } from "@/lib/permissions";

export function CrmScreenGuard({ moduleKey, children }: { moduleKey: string; children: ReactNode }) {
  const can = useCan(moduleKey);
  if (can.view) return <>{children}</>;
  return (
    <Panel className="px-4 py-6 text-[13px] text-secondary">
      Нет прав на этот раздел. Их выдаёт директор во вкладке «Права ролей».
    </Panel>
  );
}
