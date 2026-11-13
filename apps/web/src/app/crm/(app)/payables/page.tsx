import type { Metadata } from "next";
import Screen from "@/app/app/payables/page";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Кредиторка" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmPayablesScreen() {
  return (
    <CrmScreenGuard moduleKey="payables">
      <Screen />
    </CrmScreenGuard>
  );
}
