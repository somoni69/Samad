import type { Metadata } from "next";
import Screen from "@/screens/rules";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Правила" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmRulesScreen() {
  return (
    <CrmScreenGuard moduleKey="rules">
      <Screen />
    </CrmScreenGuard>
  );
}
