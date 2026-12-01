import type { Metadata } from "next";
import Screen from "@/screens/twin";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "3D-карта" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmTwinScreen() {
  return (
    <CrmScreenGuard moduleKey="chess">
      <Screen />
    </CrmScreenGuard>
  );
}
