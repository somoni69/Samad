import Screen from "@/app/app/sms/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmSmsScreen() {
  return (
    <CrmScreenGuard moduleKey="sms">
      <Screen />
    </CrmScreenGuard>
  );
}
