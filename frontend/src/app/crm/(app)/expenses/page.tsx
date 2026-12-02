import type { Metadata } from "next";
import Screen from "@/screens/expenses";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Расходы" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmExpensesScreen() {
  return (
    <CrmScreenGuard moduleKey="expenses">
      <Screen />
    </CrmScreenGuard>
  );
}
