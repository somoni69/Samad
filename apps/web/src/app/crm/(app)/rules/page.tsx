import type { Metadata } from "next";
import Screen from "@/app/app/rules/page";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Правила" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmRulesScreen() {
  return (
    <CrmScreenGuard moduleKey="rules">
      <Screen />
    </CrmScreenGuard>
  );
}
