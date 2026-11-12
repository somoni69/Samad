import Screen from "@/app/app/assistant/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmAssistantScreen() {
  return (
    <CrmScreenGuard moduleKey="assistant">
      <Screen />
    </CrmScreenGuard>
  );
}
