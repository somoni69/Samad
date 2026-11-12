import Screen from "@/app/app/accounts/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmAccountsScreen() {
  return (
    <CrmScreenGuard moduleKey="accounts">
      <Screen />
    </CrmScreenGuard>
  );
}
