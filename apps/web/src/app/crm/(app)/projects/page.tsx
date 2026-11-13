import type { Metadata } from "next";
import Screen from "@/app/app/projects/page";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Проекты" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmProjectsScreen() {
  return (
    <CrmScreenGuard moduleKey="projects">
      <Screen />
    </CrmScreenGuard>
  );
}
