import type { Metadata } from "next";
import Screen from "@/screens/leads";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Лиды" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmLeadsScreen() {
  return (
    <CrmScreenGuard moduleKey="leads">
      <Screen />
    </CrmScreenGuard>
  );
}
