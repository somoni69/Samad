import Screen from "@/app/app/invoices/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmInvoicesScreen() {
  return (
    <CrmScreenGuard moduleKey="invoices">
      <Screen />
    </CrmScreenGuard>
  );
}
