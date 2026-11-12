import Screen from "@/app/app/warehouse/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmWarehouseScreen() {
  return (
    <CrmScreenGuard moduleKey="warehouse">
      <Screen />
    </CrmScreenGuard>
  );
}
