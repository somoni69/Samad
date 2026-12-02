import type { Metadata } from "next";
import Screen from "@/screens/receipts";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Приходы" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmReceiptsScreen() {
  return (
    <CrmScreenGuard moduleKey="receipts">
      <Screen />
    </CrmScreenGuard>
  );
}
