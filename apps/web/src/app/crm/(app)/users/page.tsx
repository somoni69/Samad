import type { Metadata } from "next";
import Screen from "@/app/app/users/page";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Пользователи и роли" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmUsersScreen() {
  return (
    <CrmScreenGuard moduleKey="users">
      <Screen />
    </CrmScreenGuard>
  );
}
