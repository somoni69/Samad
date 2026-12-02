import type { Metadata } from "next";
import Screen from "@/screens/projects";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Проекты" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmProjectsScreen() {
  return (
    <CrmScreenGuard moduleKey="projects">
      <Screen />
    </CrmScreenGuard>
  );
}
