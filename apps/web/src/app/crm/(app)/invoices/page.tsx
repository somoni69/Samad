import type { Metadata } from "next";
import Screen from "@/screens/invoices";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Накладные" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmInvoicesScreen() {
  return (
    <CrmScreenGuard moduleKey="invoices">
      <Screen />
    </CrmScreenGuard>
  );
}
