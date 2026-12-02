import type { Metadata } from "next";
import Screen from "@/screens/notifications";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Уведомления" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmNotificationsScreen() {
  return (
    <CrmScreenGuard moduleKey="notifications">
      <Screen />
    </CrmScreenGuard>
  );
}
