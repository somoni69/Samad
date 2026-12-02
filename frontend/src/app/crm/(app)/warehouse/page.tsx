import type { Metadata } from "next";
import Screen from "@/screens/warehouse";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Склад" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmWarehouseScreen() {
  return (
    <CrmScreenGuard moduleKey="warehouse">
      <Screen />
    </CrmScreenGuard>
  );
}
