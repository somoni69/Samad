import type { Metadata } from "next";
import Screen from "@/app/app/reports/page";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Аналитика и отчёты" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmReportsScreen() {
  return (
    <CrmScreenGuard moduleKey="reports">
      <Screen />
    </CrmScreenGuard>
  );
}
