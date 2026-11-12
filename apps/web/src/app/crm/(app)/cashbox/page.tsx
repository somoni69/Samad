import Screen from "@/app/app/cashbox/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmCashboxScreen() {
  return (
    <CrmScreenGuard moduleKey="cashbox">
      <Screen />
    </CrmScreenGuard>
  );
}
