import type { Metadata } from "next";
import Screen from "@/screens/contracts";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Договоры" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmContractsScreen() {
  return (
    <CrmScreenGuard moduleKey="contracts">
      <Screen />
    </CrmScreenGuard>
  );
}
