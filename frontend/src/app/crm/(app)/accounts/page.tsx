import type { Metadata } from "next";
import Screen from "@/screens/accounts";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Счета" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmAccountsScreen() {
  return (
    <CrmScreenGuard moduleKey="accounts">
      <Screen />
    </CrmScreenGuard>
  );
}
