import type { Metadata } from "next";
import Screen from "@/screens/sms";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "SMS шаблоны" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmSmsScreen() {
  return (
    <CrmScreenGuard moduleKey="sms">
      <Screen />
    </CrmScreenGuard>
  );
}
