import Screen from "@/app/app/exchangerates/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmExchangeratesScreen() {
  return (
    <CrmScreenGuard moduleKey="exchangerates">
      <Screen />
    </CrmScreenGuard>
  );
}
