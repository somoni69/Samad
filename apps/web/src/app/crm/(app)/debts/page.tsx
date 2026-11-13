import type { Metadata } from "next";
import Screen from "@/app/app/debts/page";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Дебиторка" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmDebtsScreen() {
  return (
    <CrmScreenGuard moduleKey="debts">
      <Screen />
    </CrmScreenGuard>
  );
}
