"use client";

import { CashJournal } from "@/features/finance/cash-journal";

export default function ReceiptsPage() {
  return (
    <CashJournal
      kind="income"
      title="Приходы"
      description="Проведённые приходные ордера. Ликвидированные стоят отдельно и в итог не входят."
    />
  );
}
