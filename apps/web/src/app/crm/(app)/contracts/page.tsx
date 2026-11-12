import Screen from "@/app/app/contracts/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmContractsScreen() {
  return (
    <CrmScreenGuard moduleKey="contracts">
      <Screen />
    </CrmScreenGuard>
  );
}
