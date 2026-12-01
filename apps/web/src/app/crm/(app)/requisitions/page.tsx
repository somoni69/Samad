import type { Metadata } from "next";
import Screen from "@/screens/requisitions";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Заявки на склад" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmRequisitionsScreen() {
  return (
    <CrmScreenGuard moduleKey="requisitions">
      <Screen />
    </CrmScreenGuard>
  );
}
