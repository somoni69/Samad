import type { Metadata } from "next";
import Screen from "@/screens/schedule";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "График стройки" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmScheduleScreen() {
  return (
    <CrmScreenGuard moduleKey="schedule">
      <Screen />
    </CrmScreenGuard>
  );
}
