import Screen from "@/app/app/twin/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmTwinScreen() {
  return (
    <CrmScreenGuard moduleKey="chess">
      <Screen />
    </CrmScreenGuard>
  );
}
