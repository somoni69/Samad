import type { Metadata } from "next";
import Screen from "@/app/app/assets/page";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Имущество" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmAssetsScreen() {
  return (
    <CrmScreenGuard moduleKey="assets">
      <Screen />
    </CrmScreenGuard>
  );
}
