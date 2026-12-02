import type { Metadata } from "next";
import Screen from "@/screens/client-portal";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Кабинет клиента" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmClientPortalScreen() {
  return (
    <CrmScreenGuard moduleKey="client-portal">
      <Screen />
    </CrmScreenGuard>
  );
}
