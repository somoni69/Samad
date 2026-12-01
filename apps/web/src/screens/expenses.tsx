"use client";

import { CashJournal } from "@/features/finance/cash-journal";

export default function ExpensesPage() {
  return <CashJournal kind="expense" title="Расходы" />;
}
