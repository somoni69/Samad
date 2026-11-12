import Screen from "@/app/app/today/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmTodayScreen() {
  return (
    <CrmScreenGuard moduleKey="today">
      <Screen />
    </CrmScreenGuard>
  );
}
