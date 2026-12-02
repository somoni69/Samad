import type { Metadata } from "next";
import Screen from "@/screens/housing";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Квартплата" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmHousingScreen() {
  return (
    <CrmScreenGuard moduleKey="housing">
      <Screen />
    </CrmScreenGuard>
  );
}
