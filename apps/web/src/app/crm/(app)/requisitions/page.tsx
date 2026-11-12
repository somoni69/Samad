import Screen from "@/app/app/requisitions/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmRequisitionsScreen() {
  return (
    <CrmScreenGuard moduleKey="requisitions">
      <Screen />
    </CrmScreenGuard>
  );
}
