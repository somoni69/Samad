import type { Metadata } from "next";
import Screen from "@/app/app/contracts/page";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Договоры" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmContractsScreen() {
  return (
    <CrmScreenGuard moduleKey="contracts">
      <Screen />
    </CrmScreenGuard>
  );
}
