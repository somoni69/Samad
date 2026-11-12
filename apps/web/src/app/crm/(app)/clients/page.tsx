import Screen from "@/app/app/clients/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmClientsScreen() {
  return (
    <CrmScreenGuard moduleKey="clients">
      <Screen />
    </CrmScreenGuard>
  );
}
