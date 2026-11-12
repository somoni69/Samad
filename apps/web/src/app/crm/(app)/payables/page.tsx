import Screen from "@/app/app/payables/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmPayablesScreen() {
  return (
    <CrmScreenGuard moduleKey="payables">
      <Screen />
    </CrmScreenGuard>
  );
}
