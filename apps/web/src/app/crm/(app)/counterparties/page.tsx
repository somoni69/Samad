import type { Metadata } from "next";
import Screen from "@/app/app/counterparties/page";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Контрагенты" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmCounterpartiesScreen() {
  return (
    <CrmScreenGuard moduleKey="counterparties">
      <Screen />
    </CrmScreenGuard>
  );
}
