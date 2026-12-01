import type { Metadata } from "next";
import Screen from "@/screens/modules";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Центр модулей" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmModulesScreen() {
  return (
    <CrmScreenGuard moduleKey="modules">
      <Screen />
    </CrmScreenGuard>
  );
}
