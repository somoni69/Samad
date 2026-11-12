import Screen from "@/app/app/notifications/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmNotificationsScreen() {
  return (
    <CrmScreenGuard moduleKey="notifications">
      <Screen />
    </CrmScreenGuard>
  );
}
