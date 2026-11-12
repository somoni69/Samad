import Screen from "@/app/app/schedule/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmScheduleScreen() {
  return (
    <CrmScreenGuard moduleKey="schedule">
      <Screen />
    </CrmScreenGuard>
  );
}
