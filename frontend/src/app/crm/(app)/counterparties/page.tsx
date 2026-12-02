import type { Metadata } from "next";
import Screen from "@/screens/counterparties";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Контрагенты" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmCounterpartiesScreen() {
  return (
    <CrmScreenGuard moduleKey="counterparties">
      <Screen />
    </CrmScreenGuard>
  );
}
