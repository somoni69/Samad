import type { Metadata } from "next";
import Screen from "@/screens/cashbox";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Касса" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmCashboxScreen() {
  return (
    <CrmScreenGuard moduleKey="cashbox">
      <Screen />
    </CrmScreenGuard>
  );
}
