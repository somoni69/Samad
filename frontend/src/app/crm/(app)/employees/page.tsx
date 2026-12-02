import type { Metadata } from "next";
import Screen from "@/screens/employees";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Сотрудники" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmEmployeesScreen() {
  return (
    <CrmScreenGuard moduleKey="employees">
      <Screen />
    </CrmScreenGuard>
  );
}
