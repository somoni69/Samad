import Screen from "@/app/app/client-portal/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmClientPortalScreen() {
  return (
    <CrmScreenGuard moduleKey="client-portal">
      <Screen />
    </CrmScreenGuard>
  );
}
