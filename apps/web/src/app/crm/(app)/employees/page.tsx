import type { Metadata } from "next";
import Screen from "@/app/app/employees/page";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Сотрудники" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmEmployeesScreen() {
  return (
    <CrmScreenGuard moduleKey="employees">
      <Screen />
    </CrmScreenGuard>
  );
}
