import type { Metadata } from "next";
import Screen from "@/screens/reports";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Аналитика и отчёты" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmReportsScreen() {
  return (
    <CrmScreenGuard moduleKey="reports">
      <Screen />
    </CrmScreenGuard>
  );
}
