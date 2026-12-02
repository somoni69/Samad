import type { Metadata } from "next";
import Screen from "@/screens/payroll";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Ведомость" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmPayrollScreen() {
  return (
    <CrmScreenGuard moduleKey="payroll">
      <Screen />
    </CrmScreenGuard>
  );
}
