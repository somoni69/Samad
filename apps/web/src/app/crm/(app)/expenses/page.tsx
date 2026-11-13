import type { Metadata } from "next";
import Screen from "@/app/app/expenses/page";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Расходы" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmExpensesScreen() {
  return (
    <CrmScreenGuard moduleKey="expenses">
      <Screen />
    </CrmScreenGuard>
  );
}
