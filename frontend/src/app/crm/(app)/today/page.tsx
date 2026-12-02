import type { Metadata } from "next";
import Screen from "@/screens/today";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Дела на сегодня" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmTodayScreen() {
  return (
    <CrmScreenGuard moduleKey="today">
      <Screen />
    </CrmScreenGuard>
  );
}
