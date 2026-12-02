import type { Metadata } from "next";
import Screen from "@/screens/debts";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Дебиторка" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmDebtsScreen() {
  return (
    <CrmScreenGuard moduleKey="debts">
      <Screen />
    </CrmScreenGuard>
  );
}
