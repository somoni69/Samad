import type { Metadata } from "next";
import Screen from "@/screens/clients";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Клиенты" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmClientsScreen() {
  return (
    <CrmScreenGuard moduleKey="clients">
      <Screen />
    </CrmScreenGuard>
  );
}
