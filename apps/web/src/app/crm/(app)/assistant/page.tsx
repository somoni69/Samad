import type { Metadata } from "next";
import Screen from "@/screens/assistant";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Помощник" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmAssistantScreen() {
  return (
    <CrmScreenGuard moduleKey="assistant">
      <Screen />
    </CrmScreenGuard>
  );
}
