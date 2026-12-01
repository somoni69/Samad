import type { Metadata } from "next";
import Screen from "@/screens/chess";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Шахматка и фасад" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmChessScreen() {
  return (
    <CrmScreenGuard moduleKey="chess">
      <Screen />
    </CrmScreenGuard>
  );
}
